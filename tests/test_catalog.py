# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build
from refresh_access import addresses


class CatalogTests(unittest.TestCase):
    def test_inventory(self):
        data = build.records()
        files = data["files"]
        releases = [e for e in data["events"] if e["evidence"] == "Archived"]
        key = lambda item: (item["package"], item["code"])
        self.assertEqual(len(releases), len(set(map(key, releases))))
        self.assertEqual(set(map(key, files)), set(map(key, releases)))
        self.assertEqual(len(set(x["package"] for x in files)), 6)
        self.assertEqual((len(files), len(releases)), (87, 76))
        self.assertEqual(sum(x["size"] for x in files), 27399200534)
        by_release = {key(f): f["signer"] for f in files if f["signer"]}
        signers = {f["path"]: by_release[key(f)] for f in files}
        checks = build.read("signatures.csv")
        self.assertEqual(len(checks), 207)
        for check in checks:
            parent = check["APK path or XAPK member"].split("!")[0]
            self.assertEqual(signers[parent], check["Certificate SHA-256"])

    def test_public_build(self):
        self.assertFalse(build.records()["downloads"])
        self.assertEqual(set(build.REPORTS), {p.name for p in (build.ROOT / "research").iterdir()})
        page = build.render()
        self.assertIn('"downloads":false', page)
        for marker in ["DATA_HERE", "/*STYLE*/", "/*SCRIPT*/", "drive.google.com",
                       "private/research", "blob.core.windows.net", "sig="]:
            self.assertNotIn(marker, page, marker)

    def test_only_exact_addresses(self):
        self.assertEqual(addresses("1.1.1.1", "2606:4700:4700::1111"),
                         ["1.1.1.1/32", "2606:4700:4700::1111/128"])
        for v4, v6 in [("127.0.0.1", "::1"), ("1.1.1.1", "2606:4700::/64"),
                       ("1.1.1.1/24", "2606:4700::1")]:
            with self.assertRaises(ValueError):
                addresses(v4, v6)
