"""Récupère et vérifie les fichiers CC0. Les textures distribuées suffisent hors ligne."""

import hashlib
import json
import urllib.request as net
from pathlib import Path


def get(url):
    return net.urlopen(
        net.Request(
            url, headers={"User-Agent": "PoquetWorld/1.0 educational research"}
        ),
        timeout=90,
    ).read()


dst = Path("public/maps")
dst.mkdir(parents=True, exist_ok=True)
manifest = {}
for name in [
    "burned_ground_01",
    "brown_mud_rocks_01",
    "forest_ground_04",
    "leafy_grass",
    "bark_brown_02",
    "rock_ground_02",
]:
    files = json.loads(get("https://api.polyhaven.com/files/" + name))
    for layer in ["Diffuse", "nor_gl", "arm", "Displacement"]:
        size = "2k" if layer in ("Diffuse", "nor_gl") else "1k"
        f = files[layer][size]["jpg"]
        path = dst / (name + "_" + layer + ".jpg")
        data = path.read_bytes() if path.exists() else get(f["url"])
        assert hashlib.md5(data).hexdigest() == f["md5"]
        path.write_bytes(data)
        manifest[path.name] = f
        print(path, flush=True)
(dst / "sources.json").write_text(json.dumps(manifest, indent=2))
