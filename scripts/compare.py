"""Mesures descriptives locales et planches. Aucune donnée privée servie par Vite."""

import json
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

def report(a):
    r, g, b = a.transpose(2, 0, 1)
    return dict(
        rgb=np.round(a.mean((0, 1)), 1).tolist(),
        std=np.round(a.std((0, 1)), 1).tolist(),
        green=round(float(np.mean((g > r + 3) & (g > b + 8))), 3),
        white=round(float(np.mean(np.min(a, axis=2) > 248)), 4),
    )


def label(im, x, y, s):
    ImageDraw.Draw(im).text(
        (x + 12, y + 7), s, fill="white", font=ImageFont.truetype("DejaVuSans.ttf", 16)
    )


out = Path("local/review")
out.mkdir(parents=True, exist_ok=True)


def compare(suffix, src, real):
    synthetic = (
        "Three.js   /   734   /   pose de comparaison WebODM   /   rectifié"
        if suffix == "pose"
        else "Three.js   /   734   /   55 m   /   rectifié"
    )
    board = Image.new("RGB", (1680, 1210), (21, 31, 31))
    stats = {}
    for i, (name, path, box) in enumerate(
        [
            (
                "Photographie de référence",
                real,
                (2166, 1900),
            ),
            (synthetic, src, (1690, 1470)),
        ]
    ):
        im = Image.open(path).convert("RGB")
        assert im.size == (5280, 3956)
        stats[name] = report(np.asarray(im, dtype="int16")[::4, ::4])
        x = i * 840
        label(board, x, 0, name)
        board.paste(im.resize((840, 630), Image.Resampling.LANCZOS), (x, 36))
        label(board, x, 666, f"Détail 1:1     x {box[0]}   y {box[1]}")
        board.paste(im.crop((*box, box[0] + 840, box[1] + 508)), (x, 702))
    board.save(out / f"{suffix}-comparaison.jpg", quality=96)
    (out / f"{suffix}-stats.json").write_text(json.dumps(stats, indent=2))
    print(stats)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version")
    parser.add_argument("synthetique", type=Path)
    parser.add_argument("reference", type=Path)
    args = parser.parse_args()
    compare(args.version, args.synthetique, args.reference)
