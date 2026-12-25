import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

from catalog import build, version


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
            "api": 1, "game": "26.3", "id": "example", "name": "Example",
            "version": "1.0.0", "scope": "client", "description": "A test.",
            "mixins": [{"target": "client.movementFov", "kind": "modify", "handler": "apply"}]
        }))
        self.source = self.mod / "client.ts"
        self.source.write_text("throw Error('This file is data');")

    def test_reproducible_archive_and_digest(self):
        files = build(self.root)
        self.assertEqual(files, build(self.root))
        data = files["example.webmc.zip"]
        item = json.loads(files["catalog.json"])["items"][0]
        self.assertEqual(item["sha256"], hashlib.sha256(data).hexdigest())
        self.assertEqual(item["size"], len(data))
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            self.assertEqual(archive.namelist(), ["LICENSE.txt", "client.ts", "mod.json"])
            self.assertEqual(archive.read("client.ts"), self.source.read_bytes())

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

    def test_missing_handler(self):
        self.source.unlink()
        with self.assertRaisesRegex(ValueError, "handler"):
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

    def test_separate_game_catalogs(self):
        legacy = build(self.root)
        client = self.add_client()
        font = client / "assets/hud/font.woff2"
        font.parent.mkdir(parents=True)
        font.write_bytes(b"\xff\x00")
        files = build(self.root)
        self.assertEqual(files, build(self.root))
        self.assertEqual(files["example.webmc.zip"], legacy["example.webmc.zip"])
        self.assertEqual(files["catalog-26.3.json"], legacy["catalog.json"])
        index = json.loads(files["catalog.json"])
        self.assertEqual(index["game"], "26.4.1")
        item, = index["items"]
        data = files["hud.wcmod"]
        self.assertEqual(item["id"], "hud")
        self.assertEqual(item["size"], len(data))
        self.assertEqual(item["sha256"], hashlib.sha256(data).hexdigest())
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            self.assertEqual(archive.read("assets/hud/font.woff2"), font.read_bytes())
            self.assertEqual(archive.read("LICENSE.txt"), (self.root / "LICENSE").read_bytes())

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

    def test_legacy_rejects_client_tree(self):
        nested = self.mod / "src/client/mod.ts"
        nested.parent.mkdir(parents=True)
        nested.write_bytes(b"")
        with self.assertRaisesRegex(ValueError, "unsupported"):
            build(self.root)
