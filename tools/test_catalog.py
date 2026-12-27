import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

from catalog import build, version
from discover import FEED, prepare


class PackageTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / "LICENSE").write_bytes(b"MIT License\nTest\n")
        self.mod = self.root / "mods" / "example"
        self.mod.mkdir(parents=True)
        self.record = {"id": "example", "author": "Contributor", "category": "Camera"}
        self.index = self.root / "catalog.json"
        self.index.write_text(json.dumps([self.record]))
        self.manifest = self.mod / "mod.json"
        self.manifest.write_text(json.dumps({
            "game": "26.4.1", "id": "example", "name": "Example", "version": "1.0.0",
            "authors": ["Contributor"], "license": "MIT", "description": "A test."
        }))
        self.source = self.mod / "src/client/mod.ts"
        self.source.parent.mkdir(parents=True)
        self.source.write_text("throw Error('This file is data');")

    def test_reproducible_archive_and_digest(self):
        files = build(self.root)
        self.assertEqual(files, build(self.root))
        data = files["example.wcmod"]
        item = json.loads(files["catalog.json"])["items"][0]
        self.assertEqual(item["sha256"], hashlib.sha256(data).hexdigest())
        self.assertEqual(item["size"], len(data))
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            self.assertEqual(archive.namelist(), ["LICENSE.txt", "mod.json", "src/client/mod.ts"])
            self.assertEqual(archive.read("src/client/mod.ts"), self.source.read_bytes())

    def test_duplicate_and_unsafe_records(self):
        for entries in [[self.record] * 2, [dict(self.record, id="../example")],
                        [dict(self.record, path="outside")], []]:
            self.index.write_text(json.dumps(entries))
            with self.assertRaises(ValueError):
                build(self.root)

    def test_version(self):
        self.assertGreater(version("1.10.0"), version("1.9.4"))
        for value in ["1.0", "v2.0.0", "01.2.3", "1.2.3-beta", None]:
            with self.assertRaises(ValueError):
                version(value)

    def test_missing_entry(self):
        self.source.unlink()
        with self.assertRaisesRegex(ValueError, "entry"):
            build(self.root)

    def test_ambiguous_json(self):
        self.manifest.write_text('{"api":1,"api":2}')
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            build(self.root)

    def test_unlisted_folder(self):
        (self.mod.parent / "other").mkdir()
        with self.assertRaisesRegex(ValueError, "Unlisted"):
            build(self.root)

    def test_unsupported_file(self):
        (self.mod / ".env").write_text("private")
        with self.assertRaisesRegex(ValueError, "unsupported"):
            build(self.root)

    def test_symlink(self):
        link = self.mod / "other.ts"
        try:
            link.symlink_to(self.source)
        except OSError:
            self.skipTest("Symlinks unavailable")
        with self.assertRaisesRegex(ValueError, "links"):
            build(self.root)

    def test_solar_release(self):
        data = build()["solar_client.wcmod"]
        self.assertEqual(data, build()["solar_client.wcmod"])
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            names = archive.namelist()
            self.assertIn("src/client/mod.js", names)
            self.assertIn("src/client/core/theme.ts", names)
            self.assertIn("src/client/menu/assets/fonts-license.txt", names)
            self.assertNotIn("DEVELOPMENT.md", names)
            self.assertFalse(any(name.startswith("tests/") for name in names))
            self.assertEqual(archive.getinfo("src/client/mod.js").compress_type, zipfile.ZIP_DEFLATED)

    def add_client(self):
        client = self.root / "mods" / "hud"
        entry = client / "src/client/mod.ts"
        entry.parent.mkdir(parents=True)
        entry.write_bytes(b"throw Error('Do not execute mod code');")
        (client / "mod.json").write_text(json.dumps({
            "game": "26.4.1", "id": "hud", "name": "HUD", "version": "1.0.0",
            "authors": ["Contributor"], "license": "MIT", "description": "A test."
        }))
        self.index.write_text(json.dumps([dict(self.record, id="hud"), self.record]))
        return client

    def test_all_mods_in_discover(self):
        client = self.add_client()
        font = client / "assets/hud/font.woff2"
        font.parent.mkdir(parents=True)
        font.write_bytes(b"\xff\x00")
        files = build(self.root)
        index = json.loads(files["catalog.json"])
        self.assertEqual(index["game"], "26.4.1")
        self.assertEqual([item["id"] for item in index["items"]], ["hud", "example"])
        for item in index["items"]:
            data = files[item["id"] + ".wcmod"]
            self.assertEqual(item["size"], len(data))
            self.assertEqual(item["sha256"], hashlib.sha256(data).hexdigest())
        with zipfile.ZipFile(io.BytesIO(files["hud.wcmod"])) as archive:
            self.assertEqual(archive.read("assets/hud/font.woff2"), font.read_bytes())

    def test_client_requires_own_namespace_and_entry(self):
        client = self.add_client()
        for path in ("assets/other/font.woff2", "src/server/mod.rs", "tests/.env", "src/client/a.js"):
            with self.subTest(path=path):
                bad = client / path
                bad.parent.mkdir(parents=True, exist_ok=True)
                bad.write_bytes(b"")
                with self.assertRaisesRegex(ValueError, "unsupported"):
                    build(self.root)
                bad.unlink()
        (client / "src/client/mod.ts").unlink()
        with self.assertRaisesRegex(ValueError, "entry point"):
            build(self.root)

    def test_current_packages_only(self):
        files = build(self.root)
        self.assertEqual(set(files), {"example.wcmod", "catalog.json", "SHA256SUMS"})
        item, = json.loads(files["catalog.json"])["items"]
        self.assertEqual((item["name"], item["description"], item["side"]), ("Example", "A test.", "client"))
        self.assertNotIn("iconSha256", item)
        (self.mod / "icon.png").write_bytes(b"bad")
        with self.assertRaisesRegex(ValueError, "invalid PNG"):
            build(self.root)

    def test_wrong_game_blocks_publication(self):
        self.manifest.write_text(json.dumps({**json.loads(self.manifest.read_bytes()), "game": "0.0.0"}))
        with self.assertRaisesRegex(ValueError, "expected WebCraft"):
            build(self.root)

    def test_browser_feed_matches_release_and_rejects_tampering(self):
        for name, data in build().items():
            (self.root / name).write_bytes(data)
        site = self.root / "site"
        prepare(self.root, site)
        folder = site / FEED
        self.assertEqual((folder / "index.json").read_bytes(), (self.root / "catalog.json").read_bytes())
        index = json.loads((folder / "index.json").read_bytes())
        self.assertEqual((index["game"], index["schema"]), ("26.4.1", 1))
        self.assertEqual({m["id"] for m in index["items"]}, {p.stem for p in self.root.glob("*.wcmod")})
        for item in index["items"]:
            data = (folder / "packages" / (item["sha256"] + ".wcmod")).read_bytes()
            self.assertEqual(data, (self.root / (item["id"] + ".wcmod")).read_bytes())
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                self.assertEqual(item["name"], json.loads(archive.read("mod.json"))["name"])
                if "icon.png" in archive.namelist():
                    icon = (folder / "packages" / (item["iconSha256"] + ".png")).read_bytes()
                    self.assertEqual(icon, archive.read("icon.png"))
        (self.root / "steady.wcmod").write_bytes(b"corrupt")
        with self.assertRaisesRegex(ValueError, "digest mismatch"):
            prepare(self.root, site)
