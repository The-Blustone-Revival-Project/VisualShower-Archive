# SPDX-License-Identifier: GPL-3.0-only
"""Build the public catalog by default. --private enables local archive links."""
import argparse
import csv
import json
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
REPORTS = {
    "files.csv": "File inventory and hashes",
    "signatures.csv": "Signing certificates",
    "timeline.csv": "Timeline",
    "titles.csv": "Historical games",
    "listings.csv": "Unavailable Blustone listings",
}


def read(name):
    with (ROOT / "research" / name).open(encoding="utf-8-sig", newline="") as data:
        return list(csv.DictReader(data))


def records(private=False):
    files, events = [], []
    paths = set()
    for item in read("files.csv"):
        path = item["Relative path"]
        if not re.fullmatch(r"archive/[a-z0-9-]+/[\d.]+-\d+/[\w.-]+\.x?apk", path):
            raise ValueError(f"Unexpected archive path: {path}")
        if path in paths or not re.fullmatch(r"[a-f0-9]{64}", item["SHA-256"]):
            raise ValueError(path)
        paths.add(path)
        if private and (ROOT / path).stat().st_size != int(item["Bytes"]):
            raise ValueError(f"Size mismatch: {path}")
        files.append(dict(package=item["Package"], code=item["Version code"],
                          size=int(item["Bytes"]), path=path, format=item["Format"],
                          hash=item["SHA-256"], signer=item["Certificate SHA-256"]))
    for row in read("timeline.csv"):
        if row["Evidence"] == "Archived" and row["File"] not in paths:
            raise ValueError(row["File"])
        events.append(dict(date=row["Date"], title=row["App"], package=row["Package"],
                           version=row["Version"], code=row["Version code"],
                           evidence=row["Evidence"], note=row["Details"], source=row["Source"]))
    return dict(files=files, events=events, downloads=private,
                exports=[[title, "research/" + name] for name, title in REPORTS.items()])


def render(private=False):
    web = ROOT / "web"
    data = json.dumps(records(private), ensure_ascii=False, separators=(",", ":"))
    return ((web / "index.html").read_text(encoding="utf8")
            .replace("/*STYLE*/", (web / "site.css").read_text(encoding="utf8"))
            .replace("/*SCRIPT*/", (web / "archive.js").read_text(encoding="utf8"))
            .replace("DATA_HERE", data.replace("<", r"\u003c")))


def build(private=False):
    folder = ROOT / "dist" / ("private" if private else "public")
    (folder / "research").mkdir(parents=True, exist_ok=True)
    for name in REPORTS:
        shutil.copyfile(ROOT / "research" / name, folder / "research" / name)
    html = render(private)
    (folder / "index.html").write_text(html, encoding="utf8")
    if private:
        (ROOT / "Archive.html").write_text(
            html.replace('href="./index.html"', 'href="./Archive.html"'), encoding="utf8")
    print(folder / "index.html")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--private", action="store_true", help="Require local binaries and enable file links")
    build(parser.parse_args().private)
