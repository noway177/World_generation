"""Lecture seule d’un catalogue de vols fourni localement. Plans de comparaison locaux."""

import argparse
import json
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import shape

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("catalogue", type=Path)
parser.add_argument("--sources", type=Path, required=True, help="JSON contenant les chemins des vols")
parser.add_argument("--vol-comparaison", required=True, help="Identifiant du vol retenu pour le test WebODM")
args = parser.parse_args()
base = args.catalogue
out = Path("local/references")
out.mkdir(exist_ok=True, parents=True)


def read(path):
    return json.loads(path.read_text())


sources = read(args.sources)["datasets"]
if not 1 <= len(sources) <= 6:
    parser.error("Fournir entre un et six vols dans le manifeste.")
if args.vol_comparaison not in sources:
    parser.error("Le vol de comparaison doit figurer dans le manifeste.")


def sheet(w, h):
    a = Image.new("RGB", (w * 2, 3 * (h + 32)), (24, 30, 34))

    def paste(i, im, label):
        x, y = i % 2 * w, i // 2 * (h + 32)
        a.paste(im, (x, y))
        ImageDraw.Draw(a).text(
            (x + 8, y + h + 5), label, font=ImageFont.truetype("DejaVuSans.ttf", 15)
        )

    return a, paste


overview, overview_add = sheet(720, 540)
crops, crops_add = sheet(640, 450)
marked, marked_add = sheet(720, 540)
stats = {}
for i, (key, cfg) in enumerate(sources.items()):
    p = base / "public/datasets" / key
    imgs = read(p / "images.json")
    subset = imgs[len(imgs) // 4 : len(imgs) * 3 // 4 : max(1, len(imgs) // 60)]

    def annotations(img):
        return read(p / "annotations/annotations_working" / (img["key"] + ".json"))[
            "annotations"
        ]

    img = max(subset, key=lambda x: len(annotations(x)))
    anns = annotations(img)
    name = img["file_name"]
    im = Image.open(base / cfg["images_directory"] / name).convert("RGB")
    overview_add(
        i,
        im.resize((720, 540), Image.Resampling.LANCZOS),
        f"{key}    {name}   {len(anns)} objets",
    )
    cx, cy = im.width // 2, im.height // 2
    if anns:

        def center(ann):
            x, y, w, h = ann["bbox"]
            return int(x + w / 2), int(y + h / 2)

        cx, cy = center(
            min(anns, key=lambda a: (center(a)[0] - cx) ** 2 + (center(a)[1] - cy) ** 2)
        )
    crops_add(
        i,
        im.crop((cx - 320, cy - 225, cx + 320, cy + 225)),
        f"{key}     x {cx}   y {cy}   1:1",
    )
    # Only the local review board is annotated. The source JPG stays untouched.
    review = im.resize((720, 540), Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(review)
    for ann in anns:
        for seg in ann["segmentation"]:
            points = list(
                zip(
                    np.array(seg[::2]) * 720 / im.width,
                    np.array(seg[1::2]) * 540 / im.height,
                )
            )
            draw.line(points + [points[0]], fill="#FF6949", width=2)
    marked_add(i, review, f"{key}     contours COCO")
    rgb = np.asarray(im, dtype=np.int16)[::5, ::5]
    r, g, b = rgb.transpose(2, 0, 1)
    cam = next(iter(read(p / "cameras.json").values()))
    dims = []
    centers = []
    for f in read(p / "world-annotations_working.geojson")["features"]:
        box = shape(f["geometry"]).minimum_rotated_rectangle
        if box.geom_type != "Polygon":
            continue
        e = np.diff(np.asarray(box.exterior.coords)[:, :2], axis=0)
        w, l = sorted(np.linalg.norm(e[:2], axis=1))
        angle = np.degrees(np.arctan2(*e[np.argmax(np.linalg.norm(e, axis=1))])) % 180
        dims.append([w, l, angle])
        centers.append(list(box.centroid.coords[0][:2]))
    result = dict(
        file=name,
        key=img["key"],
        cropCenter=[cx, cy],
        objects=len(anns),
        rgb=rgb.mean((0, 1)).round(1).tolist(),
        std=rgb.std((0, 1)).round(1).tolist(),
        greenRatio=round(float(((g > r + 3) & (g > b + 8)).mean()), 3),
        worldCount=len(dims),
        boxP10_50_90=np.round(np.percentile(dims, [10, 50, 90], axis=0), 2).tolist()
        if dims
        else [],
        fx=round(cam["focal_x"] * 5280, 2),
    )
    if len(centers) > 1:
        pts = np.array(centers)
        d = np.hypot(pts[:, 0:1] - pts[:, 0], pts[:, 1:2] - pts[:, 1])
        np.fill_diagonal(d, np.inf)
        result["neighborP10_50_90"] = (
            np.percentile(d.min(axis=1), [10, 50, 90]).round(2).tolist()
        )
        result["angleBins30deg"] = np.histogram(
            np.array(dims)[:, 2], bins=np.arange(0, 181, 30)
        )[0].tolist()
    if cfg.get("geometry", {}).get("dtm"):
        with rasterio.open(base / cfg["geometry"]["dtm"]) as src:
            x, y, z = img["cameraCenter"]
            h = float(next(src.sample([(x, y)]))[0])
            from rasterio.windows import from_bounds

            t = src.read(
                1,
                window=from_bounds(x - 40, y - 40, x + 40, y + 40, src.transform),
                out_shape=(80, 80),
                masked=True,
                boundless=True,
            )
            slope = np.ma.hypot(*np.gradient(t))
            result.update(
                agl=round(z - h, 2),
                heightP05_95=np.percentile(t.compressed(), [5, 95]).round(2).tolist(),
                slopeP50_90=np.percentile(slope.compressed(), [50, 90])
                .round(3)
                .tolist(),
            )
            if key == args.vol_comparaison:
                # This local camera-only test also exercises WebODM ingestion.
                shot = next(
                    f
                    for f in read(p / "shots.geojson")["features"]
                    if f["properties"]["filename"] == name
                )
                data = dict(
                    origin=[x, y, h],
                    cameras=read(p / "cameras.json"),
                    shots=dict(features=[shot]),
                )
                (out / "camera.json").write_text(json.dumps(data, indent=2))
                job = dict(
                    output="local/registration",
                    scenes=[dict(seed=734)],
                    mesh=False,
                    posesFile=str(out / "camera.json"),
                )
                (out / "job.json").write_text(json.dumps(job, indent=2))
    stats[key] = result
    print(key, result, flush=True)
marked.save(out / "annotations.jpg", quality=95)
overview.save(out / "planche.jpg", quality=95)
crops.save(out / "details.png")
(out / "stats.json").write_text(json.dumps(stats, indent=2))
