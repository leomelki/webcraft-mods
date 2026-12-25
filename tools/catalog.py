"""Build the public catalog. Never import mod code."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import zipfile

GAME = "26.4.1"
ROOT = Path(__file__).resolve().parents[1]
ID = re.compile(r"[a-z][a-z0-9_]{0,47}")
RESERVED = {"studio", "auth", "account", "accounts", "login", "microsoft", "node_modules",
            "constructor", "prototype", "minecraft", "webmc", "versions"}
BINARY = {".png", ".woff2"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def strict_json(data):
    def unique(pairs):
        result = dict(pairs)
        require(len(result) == len(pairs), "Duplicate JSON key")
        return result

    def invalid(value):
        raise ValueError(f"Invalid JSON number {value}")

    return json.loads(data, object_pairs_hook=unique, parse_constant=invalid)


def version(value):
    require(isinstance(value, str) and re.fullmatch(r"(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}", value, re.ASCII),
            "Use a stable MAJOR.MINOR.PATCH version")
    numbers = tuple(map(int, value.split(".")))
    require(max(numbers) <= 9007199254740991, "Version component too large")
    return numbers


def label(value, limit):
    return isinstance(value, str) and value.strip() == value and 0 < len(value) <= limit and value.isprintable()


# The 26.4.1 client format discovers its entry point by convention.
CLIENT_SOURCE = re.compile(r"(src/client|tests)/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(ts|scss|txt)")
CLIENT_ASSET = re.compile(r"assets/([a-z][a-z0-9_]{0,47})/(?:[a-z0-9_-]+/)*[a-z0-9_-]+\.(png|woff2|json|txt)")


def check_client(mod, key, files):
    require(isinstance(mod, dict) and mod.get("game") == GAME, f"{key}: expected WebCraft {GAME}")
    require(mod.get("id") == key, f"{key}: expected folder ID")
    require(mod.keys() == {"id", "game", "version", "name", "description", "authors", "license"}
            and mod["license"] == "MIT", f"{key}: invalid client manifest")
    version(mod["version"])
    require(label(mod["name"], 80) and label(mod["description"], 512), f"{key}: add name and description")
    require(isinstance(mod["authors"], list) and mod["authors"] and all(label(a, 64) for a in mod["authors"]),
            f"{key}: expected authors")
    require("src/client/mod.ts" in files, f"{key}: missing client entry point")
    for name in files:
        if name in {"mod.json", "LICENSE.txt", "icon.png", "DEVELOPMENT.md"}:
            continue
        if re.fullmatch(r"src/client/(?:[A-Za-z0-9_-]+/)*assets/[a-z0-9_-]+\.(png|woff2)", name):
            continue
        asset = CLIENT_ASSET.fullmatch(name)
        require(CLIENT_SOURCE.fullmatch(name) or (asset and asset[1] == key),
                f"{key}: unsupported client path {name}")


def optimize_solar(files):
    # Transform source as data only. Keep the module paths for the WebCraft weaver.
    modules = {name: data.decode() for name, data in files.items()
               if name.startswith("src/client/") and name.endswith(".ts")}
    result = subprocess.run(["node", str(ROOT / "tools/solar.mjs")], check=True,
                            input=json.dumps(modules).encode(), stdout=subprocess.PIPE)
    for name, code in json.loads(result.stdout).items():
        del files[name]
        files[name[:-3] + ".js"] = code.encode()


def package(folder, license_text):
    key = folder.name
    files = {"LICENSE.txt": license_text}
    seen = {"license.txt"}
    size = len(license_text)
    for path in sorted(folder.rglob("*")):
        name = path.relative_to(folder).as_posix()
        require(not path.is_symlink(), f"{key}: links are not allowed")
        if path.is_dir():
            continue
        require(path.is_file() and len(name) <= 100
                and name.lower() not in seen, f"{key}: unsupported or duplicate path {name}")
        seen.add(name.lower())
        length = path.stat().st_size
        size += length
        require(length <= 2 << 20 and size <= 8 << 20 and len(seen) <= 1024, f"{key}: package limits exceeded")
        data = path.read_bytes()
        if path.suffix not in BINARY:
            data.decode("utf-8")
            require(b"\r" not in data, f"{key}: use LF line endings for {name}")
        if path.suffix == ".json":
            strict_json(data)
        files[name] = data
    require("mod.json" in files, f"{key}: missing mod.json")
    mod = strict_json(files["mod.json"])
    check_client(mod, key, files)
    files = {name: data for name, data in files.items()
             if not name.startswith("tests/") and name != "DEVELOPMENT.md"}
    if key == "solar_client":
        optimize_solar(files)
    icon = files.get("icon.png")
    if icon is not None:
        require(45 <= len(icon) <= 65536 and icon.startswith(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR")
                and all(0 < int.from_bytes(icon[i:i+4], "big") <= 512 for i in (16, 20)),
                f"{key}: invalid PNG icon")
    output = io.BytesIO()
    # Fix entry metadata and ordering for reproducible builds.
    with zipfile.ZipFile(output, "w", allowZip64=False) as archive:
        for name, data in sorted(files.items()):
            info = zipfile.ZipInfo(name, (2000, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, data)
    return mod, output.getvalue(), icon


def build(root=ROOT, base=None):
    catalog = root / "catalog.json"
    license_path = root / "LICENSE"
    directory = root / "mods"
    require(not any(p.is_symlink() for p in (catalog, license_path, directory)), "Unexpected link at catalog root")
    records = strict_json(catalog.read_bytes())
    require(isinstance(records, list) and 1 <= len(records) <= 128, "Expected 1 to 128 catalog entries")
    folders = {}
    for folder in directory.iterdir():
        require(folder.is_dir() and not folder.is_symlink() and ID.fullmatch(folder.name)
                and folder.name not in RESERVED, f"Invalid mod directory {folder.name}")
        folders[folder.name] = folder
    license_text = license_path.read_bytes()
    require(license_text.startswith(b"MIT License\n"), "Missing MIT license")
    items, assets = [], {}
    for record in records:
        require(isinstance(record, dict) and set(record) == {"id", "author", "category"}
                and all(label(v, 64) for v in record.values()), "Expected id, author and category")
        key = record["id"]
        require(key in folders, f"Missing or duplicate folder for {key}")
        mod, data, icon = package(folders.pop(key), license_text)
        if base:
            check_version(root, base, key, mod["version"])
        assets[key + ".wcmod"] = data
        item = {**record, "name": mod["name"], "description": mod["description"], "side": "client",
                "version": mod["version"], "size": len(data), "sha256": hashlib.sha256(data).hexdigest()}
        if icon is not None:
            item["iconSha256"] = hashlib.sha256(icon).hexdigest()
        items.append(item)
    require(not folders, f"Unlisted mods: {sorted(folders)}")
    require(sum(item["size"] for item in items) <= 8 << 20, "Catalog exceeds 8 MiB")
    index = {"schema": 1, "game": GAME, "license": "MIT", "items": items}
    assets["catalog.json"] = (json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
    require(len(assets["catalog.json"]) <= 256 << 10, "Catalog index exceeds 256 KiB")
    assets["SHA256SUMS"] = "".join(f"{hashlib.sha256(data).hexdigest()}  {name}\n"
                                    for name, data in sorted(assets.items())).encode()
    return assets


def check_version(root, base, key, current):
    require(re.fullmatch(r"[a-f0-9]{40}", base), "Expected a full base commit")

    def git(*args):
        return subprocess.check_output(["git", *args], cwd=root)

    path = f"mods/{key}"
    if git("ls-tree", base, "--", path) and git("diff", "--name-only", base, "HEAD", "--", path):
        old = strict_json(git("show", f"{base}:{path}/mod.json"))
        require(version(current) > version(old["version"]), f"{key}: bump the version for changed files")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", help="Require version bumps against this Git commit")
    parser.add_argument("--output", type=Path, default=ROOT / "dist")
    args = parser.parse_args()
    assets = build(base=args.base)
    args.output.mkdir(exist_ok=True, parents=True)
    require(not args.output.is_symlink(), "Invalid output directory")
    for file in args.output.iterdir():
        require(file.is_file() and not file.is_symlink() and file.name in assets,
                "Unexpected files in output directory. Choose an empty --output directory.")
    for name, data in assets.items():
        (args.output / name).write_bytes(data)
        print(f"{name}  {len(data)} bytes")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"Catalog build failed: {error}")
