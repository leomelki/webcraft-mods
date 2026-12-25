"""Prepare the static Discover feed from the exact release bytes. No mod code runs."""
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

from catalog import ID, require, strict_json

GAME = "26.4.1"


def prepare(source, site):
    catalog = strict_json((source / "catalog.json").read_bytes())
    require(catalog["game"] == GAME and catalog["schema"] == 1, "Unsupported catalog")
    files = {}
    listings = []
    for item in catalog["items"]:
        key = item["id"]
        require(ID.fullmatch(key), "Invalid package ID")
        data = (source / (key + ".wcmod")).read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        require(len(data) == item["size"] and digest == item["sha256"], f"{key}: digest mismatch")
        files[digest + ".wcmod"] = data
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            mod = strict_json(archive.read("mod.json"))
            require(mod["game"] == GAME and mod["id"] == key and mod["version"] == item["version"],
                    f"{key}: manifest mismatch")
            listing = dict(item, name=mod["name"], description=mod["description"], side="client")
            if "icon.png" in archive.namelist():
                icon = archive.read("icon.png")
                require(45 <= len(icon) <= 65536 and icon.startswith(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR")
                        and all(0 < int.from_bytes(icon[i:i+4], "big") <= 512 for i in (16, 20)),
                        f"{key}: invalid PNG icon")
                listing["iconSha256"] = hashlib.sha256(icon).hexdigest()
                files[listing["iconSha256"] + ".png"] = icon
            listings.append(listing)
    index = json.dumps({"schema": 1, "game": GAME, "items": listings},
                       ensure_ascii=False, separators=(",", ":")).encode()
    require(listings and len(index) <= 256 << 10, "Invalid Discover index size")
    directory = site / GAME
    packages = directory / "packages"
    packages.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        (packages / name).write_bytes(data)
    (directory / "index.json").write_bytes(index)


if __name__ == "__main__":
    prepare(Path(sys.argv[1]), Path(sys.argv[2]))
