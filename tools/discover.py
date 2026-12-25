"""Prepare the static Discover feed from the exact release bytes. No mod code runs."""
import hashlib
import io
from pathlib import Path
import sys
import zipfile

from catalog import GAME, ID, require, strict_json


def prepare(source, site):
    index = (source / "catalog.json").read_bytes()
    catalog = strict_json(index)
    require(catalog["game"] == GAME and catalog["schema"] == 1, "Unsupported catalog")
    files = {}
    for item in catalog["items"]:
        key = item["id"]
        require(ID.fullmatch(key), "Invalid package ID")
        data = (source / (key + ".wcmod")).read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        require(len(data) == item["size"] and digest == item["sha256"], f"{key}: digest mismatch")
        files[digest + ".wcmod"] = data
        if "iconSha256" in item:
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                icon = archive.read("icon.png")
            icon_hash = hashlib.sha256(icon).hexdigest()
            require(icon_hash == item["iconSha256"], f"{key}: icon digest mismatch")
            files[icon_hash + ".png"] = icon
    directory = site / GAME
    packages = directory / "packages"
    packages.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        (packages / name).write_bytes(data)
    (directory / "index.json").write_bytes(index)


if __name__ == "__main__":
    prepare(Path(sys.argv[1]), Path(sys.argv[2]))
