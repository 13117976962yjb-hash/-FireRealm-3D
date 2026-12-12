#!/usr/bin/env python3
"""Validate the committed audio-review manifest against its local OGG assets.

This checks file integrity and metadata structure only. It does not perform
human listening, classify sound content, or grant commercial-use permission.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import unittest
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
AUDIO_DIR = ROOT / "public" / "audio-review"
MANIFEST = AUDIO_DIR / "manifest.json"
EXPECTED_IDS = {409055, 422079, 840511, 347163, 336008, 750682}
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


class AudioManifestTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(MANIFEST.read_text(encoding="utf-8"))
        cls.assets = cls.data.get("assets", [])

    def test_manifest_has_expected_unique_allowlisted_assets(self):
        ids = [item.get("id") for item in self.assets]
        self.assertEqual(set(ids), EXPECTED_IDS)
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(ids), len(EXPECTED_IDS))

    def test_each_asset_has_valid_metadata_and_cc0_source(self):
        for item in self.assets:
            with self.subTest(sound_id=item.get("id")):
                self.assertIsInstance(item.get("name"), str)
                self.assertTrue(item["name"].strip())
                self.assertIsInstance(item.get("username"), str)
                self.assertTrue(item["username"].strip())
                self.assertGreater(item.get("duration_seconds", 0), 0)
                self.assertGreater(item.get("sample_rate_hz", 0), 0)
                self.assertIn(item.get("channels"), (1, 2))
                self.assertEqual(item.get("preview"), "preview-hq-ogg")
                self.assertEqual(
                    item.get("license", "").lower().rstrip("/"),
                    "http://creativecommons.org/publicdomain/zero/1.0",
                )
                parsed = urlparse(item.get("source", ""))
                self.assertEqual(parsed.scheme, "https")
                self.assertEqual(parsed.hostname, "freesound.org")
                self.assertRegex(parsed.path, rf"/sounds/{item['id']}/?$")

    def test_source_and_published_review_pages_are_identical(self):
        source_page = ROOT / "audio-review" / "index.html"
        published_page = AUDIO_DIR / "index.html"
        self.assertTrue(source_page.is_file())
        self.assertTrue(published_page.is_file())
        self.assertEqual(
            source_page.read_text(encoding="utf-8"),
            published_page.read_text(encoding="utf-8"),
            "Published review page is stale; sync it from audio-review/index.html.",
        )

    def test_review_page_has_local_human_review_and_export_controls(self):
        page = (ROOT / "audio-review" / "index.html").read_text(encoding="utf-8")
        for required in (
            "firerealm-audio-review-v1",
            "导出我的试听记录",
            "听辨通过",
            "不适合使用",
            "发射/点火声",
            "火箭升空声",
            "哨音",
            "空中爆响",
            "连续噼啪声",
            "本机",
            "localStorage",
        ):
            with self.subTest(required=required):
                self.assertIn(required, page)
        self.assertIn("link.download='firerealm-audio-review.json'", page)

    def test_files_exist_and_match_manifest_size_hash_and_ogg_signature(self):
        for item in self.assets:
            with self.subTest(sound_id=item.get("id")):
                filename = item.get("filename", "")
                self.assertTrue(filename)
                self.assertEqual(Path(filename).name, filename)
                self.assertTrue(filename.endswith(".ogg"))
                path = AUDIO_DIR / filename
                self.assertTrue(path.is_file(), f"Missing audio file: {filename}")
                content = path.read_bytes()
                self.assertTrue(content.startswith(b"OggS"))
                self.assertEqual(len(content), item.get("bytes"))
                expected_hash = item.get("sha256", "")
                self.assertRegex(expected_hash, SHA256_RE)
                self.assertEqual(hashlib.sha256(content).hexdigest(), expected_hash)


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(AudioManifestTests)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    sys.exit(0 if result.wasSuccessful() else 1)
