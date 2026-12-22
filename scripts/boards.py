"""Contrôle visuel des sorties natives, sans chargement du simulateur."""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

root = Path(sys.argv[1] if len(sys.argv) > 1 else "exports/pilote/scene-001-734")
out = Path("local/review")
out.mkdir(exist_ok=True, parents=True)
font = ImageFont.truetype("DejaVuSans.ttf", 16)


def label(im, x, y, s):
    ImageDraw.Draw(im).text((x, y), s, fill="#ecf5f0", font=font)


board = Image.new("RGB", (1650, 1248), "#14201d")
for i, view in enumerate(sorted((root / "acquisitions").glob("vue-*"))[:3]):
    x = i * 550
    pose = json.loads((view / "camera.json").read_text())
    label(
        board,
        x + 10,
        10,
        "Vue 0"
        + str(i + 1)
        + "     /     Z = "
        + str(round(pose["center"][2], 2))
        + " m",
    )
    for j, (name, title) in enumerate(
        [
            ("rgb", "RGB"),
            ("visible", "Instances visibles"),
            ("amodal", "Instances amodales"),
        ]
    ):
        im = Image.open(view / (name + ".png")).convert("RGB")
        tile = im.resize(
            (510, 382), Image.Resampling.LANCZOS if j == 0 else Image.Resampling.NEAREST
        )
        board.paste(tile, (x + 10, 42 + 399 * j))
        if i == 0:
            box = ImageDraw.Draw(board)
            y = 54 + 399 * j
            box.rounded_rectangle(
                (x + 20, y, x + 48 + font.getlength(title), y + 30), 5, fill="#14201d"
            )
            label(board, x + 34, y + 5, title)
board.save(out / "vol.png")
view = root / "acquisitions/vue-0002"
# Same pixel window in all channels, chosen where a visible mask is incomplete.
vis, amo = (np.load(view / (m + ".npy")) for m in ("visible", "amodal"))
candidates = []
for id0 in np.unique(amo)[1:]:
    y, x = np.nonzero(amo == id0)
    cx, cy = int(x.mean()), int(y.mean())
    if 320 < cx < amo.shape[1] - 320 and 240 < cy < amo.shape[0] - 240:
        candidates.append((np.sum(vis[y, x] == 0), int(id0), cx, cy))
_, id0, cx, cy = max(candidates)
board = Image.new("RGB", (1288, 1048), "#14201d")
crop = (cx - 320, cy - 240, cx + 320, cy + 240)
depth = np.load(view / "depth_m.npy")[cy - 240 : cy + 240, cx - 320 : cx + 320]
lo, hi = np.percentile(depth, [0.5, 99.5])
for i, (name, title) in enumerate(
    [
        (
            "rgb",
            f"Vue 02   /   instance {id0}   /   1:1   /   x {cx - 320}   y {cy - 240}",
        ),
        ("depth", f"Profondeur axiale   /   blanc {lo:.2f} m   /   noir {hi:.2f} m"),
        ("visible", "Visible"),
        ("amodal", "Amodal"),
    ]
):
    if name == "depth":
        tile = Image.fromarray(
            (np.clip((hi - depth) / (hi - lo), 0, 1) * 255).astype("uint8")
        ).convert("RGB")
    else:
        tile = Image.open(view / (name + ".png")).convert("RGB").crop(crop)
    x, y = (i % 2) * 648, (i // 2) * 524
    label(board, x + 10, y + 11, title)
    board.paste(tile, (x, y + 40))
board.save(out / "occlusion.png")
