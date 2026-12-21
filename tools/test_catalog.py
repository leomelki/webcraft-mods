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
