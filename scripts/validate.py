"""Contre-vérification indépendante du vol pilote nadiral et du GLB, sans navigateur."""

import json
import struct
import sys
from pathlib import Path

import numpy as np
import shapely
from PIL import Image
from shapely.geometry import Polygon

root = (
    Path(sys.argv[1])
    if len(sys.argv) > 1
    else sorted(Path("exports").glob("*/scene-001-734"))[-1]
)


def read(p):
    return json.loads(p.read_text())


world = root / "world"
scene = read(world / "scene.json")
n = len(scene["patches"])
palette = np.array([[0, 0, 0]] + [p["color"] for p in scene["patches"]], np.uint8)
polys = [Polygon(p["polygon"]) for p in scene["patches"]]
for i, p in enumerate(polys):
    assert p.is_valid and all(p.disjoint(q) for q in polys[:i])
    assert all(p.disjoint(Polygon(o["shape"])) for o in scene["obstacles"])
    assert all(p.disjoint(Polygon(t)) for r in scene["roads"] for t in r["ribbons"])
    shapely.prepare(p)
grid = read(world / "grid.json")
dtm = np.load(world / "dtm_m.npy")
dsm = np.load(world / "dsm_m.npy")
ids = np.load(world / "ids.npy")
assert dtm.shape == dsm.shape == ids.shape == (grid["height"], grid["width"])
assert np.min(dsm - dtm) > -1e-4
assert set(np.unique(ids)) == set(range(n + 1))
# Compare with the actual float32 ground exported by GLTFExporter.
with (world / "scene.glb").open("rb") as f:
    magic, v, length, js, chunk = struct.unpack("<4s4I", f.read(20))
    assert (
        magic == b"glTF" and v == 2 and length == (world / "scene.glb").stat().st_size
    )
    doc = json.loads(f.read(js))
    assert len(doc["nodes"]) == len(scene["assets"]) + 1
    assert doc["images"] and "EXT_mesh_gpu_instancing" in doc["extensionsRequired"]
    base = f.tell() + 8

    def accessor(i):
        a = doc["accessors"][i]
        b = doc["bufferViews"][a["bufferView"]]
        return np.memmap(
            world / "scene.glb",
            mode="r",
            dtype="<f4",
            offset=base + b.get("byteOffset", 0) + a.get("byteOffset", 0),
            shape=(a["count"], 3),
        )

    xyz = accessor(doc["meshes"][0]["primitives"][0]["attributes"]["POSITION"])
    for batch, node in zip(scene["assets"], doc["nodes"][1:]):
        t = node["extensions"]["EXT_mesh_gpu_instancing"]["attributes"]["TRANSLATION"]
        assert np.isfinite(accessor(t)).all() and len(accessor(t)) == batch["instances"]
nx = (xyz[:, 2] == xyz[0, 2]).sum()
xyz = xyz.reshape(-1, nx, 3)
xs, zs = xyz[0, :, 0], xyz[:, 0, 2]


def height(x, z):
    i = np.searchsorted(xs, x) - 1
    j = np.searchsorted(zs, z) - 1
    u = (x - xs[i]) / (xs[i + 1] - xs[i])
    v = (z - zs[j]) / (zs[j + 1] - zs[j])
    h = xyz[:, :, 1]
    return np.where(
        u + v < 1,
        (1 - u - v) * h[j, i] + u * h[j, i + 1] + v * h[j + 1, i],
        (u + v - 1) * h[j + 1, i + 1] + (1 - u) * h[j + 1, i] + (1 - v) * h[j, i + 1],
    )


step = grid["step"]
axis = grid["pixel00_XZ"][0] + np.arange(ids.shape[1]) * step
errors = []
for j in range(0, len(axis), 100):
    x, z = np.meshgrid(axis, axis[j : j + 100])
    errors.append(float(np.max(np.abs(height(x, z) - dtm[j : j + 100]))))
    expect = np.zeros_like(x, dtype="uint8")
    for i, p in enumerate(polys):
        a, b, c, d = p.bounds
        region = (x >= a) & (x <= c) & (z >= b) & (z <= d)
        expect[
            region
            & shapely.contains_xy(p, x, z, where=region, out=np.zeros_like(region))
        ] = i + 1
    mism = ids[j : j + 100] != expect
    if np.any(mism):
        pts = shapely.points(x[mism], z[mism])
        assert (
            max(np.min([shapely.distance(p.boundary, pts) for p in polys], axis=0))
            < 1e-4
        )
assert max(errors) < 0.001
summary = dict(
    terrainVertices=int(xyz.size // 3),
    maxDTMErrorM=max(errors),
    heightRange=np.percentile(dtm, [5, 95]).tolist(),
    views=[],
)
assert (
    (world / "surfaces.ply")
    .read_bytes()
    .startswith(b"ply\nformat binary_little_endian")
)
samples = []
for path in sorted((root / "acquisitions").glob("vue-*")):
    m = read(path / "camera.json")
    assert m in scene["poses"]
    k = m["k"]
    w, h = k["width"], k["height"]
    im = Image.open(path / "rgb.png")
    assert im.size == (w, h) and im.mode == "RGB"
    rgb = np.asarray(im)[:, :, :3]
    assert not np.any(
        (rgb[:, :, 0] == 255) & (rgb[:, :, 1] == 32) & (rgb[:, :, 2] == 33)
    )
    dep = np.load(path / "depth_m.npy")
    visible = np.load(path / "visible.npy")
    full = np.load(path / "amodal.npy")
    assert dep.dtype == np.float32 and (dep > 0).all() and np.isfinite(dep).all()
    assert dep.shape == full.shape == visible.shape == (h, w)
    assert np.all((visible == 0) | (visible == full)) and np.any(full != visible)
    for name, mask in [("visible", visible), ("amodal", full)]:
        image = np.asarray(Image.open(path / (name + ".png")))[:, :, :3]
        assert np.array_equal(palette[mask], image)
    rows = read(path / "amodal_rows.json")
    check = np.zeros_like(full)
    for k0, runs in rows.items():
        for y, x, l in runs:
            check[y, x : x + l] = int(k0)
    assert np.array_equal(check, full)
    x0, y0, z0 = m["center"]
    j, i = np.nonzero(visible)
    d = dep[j, i]
    x = x0 + (i - k["cx"]) / k["fx"] * d
    z = z0 + (j - k["cy"]) / k["fy"] * d
    dy = np.abs(y0 - d - height(x, z))
    assert dy.max() < 0.002, dy.max()
    selected = visible[j, i]
    for id0, p in enumerate(polys, 1):
        idx = selected == id0
        assert np.all(shapely.contains_xy(p.buffer(0.0001), x[idx], z[idx]))
    samples.append((m, np.c_[x[::79], y0 - d[::79], z[::79]], selected[::79], full))
    summary["views"].append(
        dict(
            key=m["key"],
            visible=len(x),
            amodal=int(np.count_nonzero(full)),
            instances=len(np.unique(selected)),
            maxDepthErrorM=float(dy.max()),
        )
    )
# Project visible 3D points to the other camera. Allow a pixel at polygon boundaries.
for (src, pts, inst, _), (dst, _, _, mask) in zip(samples, samples[1:]):
    cv = np.array(dst["worldToCameraCV"]).reshape(4, 4).T
    pix = np.array(dst["K"]) @ (pts @ cv[:3, :3].T + cv[:3, 3]).T
    u, v = np.round(pix[:2] / pix[2]).astype(int)
    ok = (u > 0) & (v > 0) & (u < mask.shape[1] - 1) & (v < mask.shape[0] - 1)
    hit = np.any(
        [
            (mask[v[ok] + y, u[ok] + x] == inst[ok])
            for y in [-1, 0, 1]
            for x in [-1, 0, 1]
        ],
        axis=0,
    )
    assert len(hit) > 0 and hit.mean() > 0.999
    summary.setdefault("reprojected", []).append(
        [src["key"], dst["key"], int(hit.sum()), len(hit)]
    )
assert len(summary["views"]) == len(scene["poses"])
print(json.dumps(summary, indent=2))
(root / "validation.json").write_text(json.dumps(summary, indent=2))
