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

ROOT = Path(__file__).resolve().parents[1]
ID = re.compile(r"[a-z][a-z0-9_-]{0,47}")
RESERVED = {"studio", "auth", "account", "accounts", "login", "microsoft", "node_modules",
            "constructor", "prototype", "minecraft", "webmc", "versions"}
SOURCE = re.compile(r"[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:[jt]sx?|mjs|rs|css|scss|json|svg|txt|glsl|wgsl|html)")
RESOURCE = re.compile(r"(assets|data)/([a-z][a-z0-9_-]{0,47})/(?:[a-z0-9_-][a-z0-9_.-]*/)*"
                      r"[a-z0-9_-][a-z0-9_.-]*\.(?:png|ogg|tga|json|mcmeta|mcfunction|nbt|ttf|otf|lang)")
BINARY = {".png", ".ogg", ".tga", ".nbt", ".ttf", ".otf", ".woff2"}
FEATURES = {"mixins", "entry", "recipes", "shortcuts", "registries", "edits"}
FIELDS = FEATURES | {"api", "game", "id", "name", "version", "scope", "description", "depends", "conflicts", "priority"}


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


def check_manifest(mod, key, files):
    require(isinstance(mod, dict) and mod.keys() <= FIELDS, f"{key}: unknown manifest fields")
    require(mod.get("id") == key and type(mod.get("api")) is int and mod["api"] == 1
            and mod.get("game") == "26.3", f"{key}: expected folder ID, API 1 and game 26.3")
    version(mod.get("version"))
    require(label(mod.get("name"), 80) and label(mod.get("description"), 512), f"{key}: add name and description")
    scope = mod.get("scope")
    require(scope in ("client", "server", "both"), f"{key}: invalid scope")
    require(any(mod.get(field) for field in FEATURES) or any("/" in name for name in files), f"{key}: empty mod")
    for field in ("mixins", "recipes", "shortcuts", "edits"):
        values = mod.get(field, [])
        require(isinstance(values, list) and all(isinstance(v, dict) for v in values), f"{key}: invalid {field}")
    if "entry" in mod:
        require(scope != "server" and isinstance(mod["entry"], str) and mod["entry"] in files, f"{key}: invalid entry")
    require(not (scope == "server" and mod.get("shortcuts") or scope == "client" and mod.get("recipes")),
            f"{key}: incompatible scope")
    for mixin in mod.get("mixins", []):
        target = mixin.get("target")
        if isinstance(target, str):
            side = target.partition(".")[0]
        else:
            require(isinstance(target, dict) and isinstance(target.get("path"), str), f"{key}: invalid target")
            side = "client" if target["path"].startswith("js/") else "server"
        handler = {"client": "client.ts", "server": "server.rs"}.get(side)
        require(scope in ("both", side) and handler in files, f"{key}: check scope and handler file for {side}")
        require(mixin.get("kind") in ("before", "after", "modify", "wrap", "replace")
                and label(mixin.get("handler"), 128), f"{key}: invalid mixin")
    for field in ("depends", "conflicts"):
        mapping = mod.get(field, {})
        require(isinstance(mapping, dict) and all(ID.fullmatch(k) and label(v, 128)
                                                 for k, v in mapping.items()), f"{key}: invalid {field}")
    for name in files:
        asset = RESOURCE.fullmatch(name)
        if asset:
            require(asset[2] in (key, "minecraft") and
                    (scope != "server" if asset[1] == "assets" else scope != "client"),
                    f"{key}: check namespace and scope for {name}")


# The 26.4.1 client format discovers its entry point by convention.
CLIENT_SOURCE = re.compile(r"(src/client|tests)/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(ts|scss|txt)")
CLIENT_ASSET = re.compile(r"assets/([a-z][a-z0-9_]{0,47})/(?:[a-z0-9_-]+/)*[a-z0-9_-]+\.(png|woff2|json|txt)")


def check_client(mod, key, files):
    require(re.fullmatch(r"[a-z][a-z0-9_]{0,47}", key) and mod.get("id") == key,
            f"{key}: expected folder ID")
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
        if path.suffix in (".json", ".mcmeta"):
            strict_json(data)
        files[name] = data
    require("mod.json" in files, f"{key}: missing mod.json")
    mod = strict_json(files["mod.json"])
    if isinstance(mod, dict) and mod.get("game") == "26.4.1":
        check_client(mod, key, files)
        files = {name: data for name, data in files.items()
                 if not name.startswith("tests/") and name != "DEVELOPMENT.md"}
        if key == "solar_client":
            optimize_solar(files)
    else:
        for name in files:
            require(SOURCE.fullmatch(name) or RESOURCE.fullmatch(name), f"{key}: unsupported path {name}")
        check_manifest(mod, key, files)
    output = io.BytesIO()
    # Keep legacy entries stored and use fixed metadata and ordering for both formats.
    with zipfile.ZipFile(output, "w", allowZip64=False) as archive:
        for name, data in sorted(files.items()):
            info = zipfile.ZipInfo(name, (2000, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            if mod["game"] == "26.4.1":
                info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, data)
    return mod, output.getvalue()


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
    catalogs, assets = {}, {}
    for record in records:
        require(isinstance(record, dict) and set(record) == {"id", "author", "category"}
                and all(label(v, 64) for v in record.values()), "Expected id, author and category")
        key = record["id"]
        require(key in folders, f"Missing or duplicate folder for {key}")
        mod, data = package(folders.pop(key), license_text)
        if base:
            check_version(root, base, key, mod["version"])
        game = mod["game"]
        assets[key + (".wcmod" if game == "26.4.1" else ".webmc.zip")] = data
        items = catalogs.setdefault(game, [])
        items.append({**record, "version": mod["version"], "size": len(data),
                      "sha256": hashlib.sha256(data).hexdigest()})
    require(not folders, f"Unlisted mods: {sorted(folders)}")
    # Discover accepts one game version per index. Preserve the old downloads separately.
    for game, items in catalogs.items():
        name = "catalog-26.3.json" if game == "26.3" and "26.4.1" in catalogs else "catalog.json"
        if game == "26.4.1":
            require(sum(item["size"] for item in items) <= 8 << 20, "Catalog exceeds 8 MiB")
        index = {"schema": 1, "game": game, "license": "MIT", "items": items}
        assets[name] = (json.dumps(index, indent=2, ensure_ascii=False) + "\n").encode()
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
