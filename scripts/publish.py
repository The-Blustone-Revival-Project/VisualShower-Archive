# SPDX-License-Identifier: GPL-3.0-only
"""Publish the private site to an existing non-public Azure blob container."""
import argparse
import csv
import hashlib
import re
from pathlib import Path

from build import ROOT, REPORTS, build


def publish_site(container):
    if container.get_container_properties().public_access:
        raise RuntimeError("Container allows public access")
    from azure.storage.blob import ContentSettings
    build(private=True)
    folder = ROOT / "dist/private"
    for key in [*("research/" + f for f in REPORTS), "index.html"]:
        data = (folder / key).read_bytes()
        media = "text/html" if key == "index.html" else "text/csv"
        settings = ContentSettings(content_type=media + "; charset=utf-8",
                                   cache_control="private, no-store",
                                   content_disposition="inline" if media == "text/html" else "attachment")
        container.upload_blob(key, data, overwrite=True, validate_content=True,
                              content_settings=settings)
        if container.download_blob(key).readall() != data:
            raise RuntimeError(f"Remote copy differs for {key}")
        print("Published", key)


def sync_files(container, upload):
    from azure.storage.blob import ContentSettings
    from azure.core.exceptions import ResourceNotFoundError
    if container.get_container_properties().public_access:
        raise RuntimeError("Container allows public access")
    with (ROOT / "research/files.csv").open(encoding="utf-8-sig", newline="") as data:
        items = list(csv.DictReader(data))
    for item in items:
        key = item["Relative path"]
        path = ROOT / key
        if not path.resolve().is_relative_to((ROOT / "archive").resolve()):
            raise ValueError(key)
        blob = container.get_blob_client(key)
        try:
            stored = blob.get_blob_properties()
        except ResourceNotFoundError:
            if not upload:
                raise
            with path.open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != item["SHA-256"]:
                    raise ValueError(key)
                stream.seek(0)
                md5 = hashlib.file_digest(stream, "md5").digest()
                stream.seek(0)
                media = "application/vnd.android.package-archive" if key.endswith(".apk") else "application/octet-stream"
                settings = ContentSettings(content_type=media, cache_control="private, no-store",
                                           content_md5=md5,
                                           content_disposition=f'attachment; filename="{path.name}"')
                blob.upload_blob(stream, overwrite=False, validate_content=True,
                                 metadata={"sha256": item["SHA-256"]}, max_concurrency=4,
                                 content_settings=settings)
            stored = blob.get_blob_properties()
        if stored.size != int(item["Bytes"]) or stored.metadata.get("sha256") != item["SHA-256"]:
            raise RuntimeError(f"Size or SHA-256 metadata mismatch for {key}")
    print("Checked remote size and metadata for", len(items), "files")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--account", required=True)
    parser.add_argument("--container", required=True)
    parser.add_argument("--subscription", required=True)
    parser.add_argument("--upload-missing", action="store_true")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9]{3,24}", args.account):
        parser.error("Invalid storage account name")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", args.container):
        parser.error("Invalid container name")
    from azure.identity import AzureCliCredential
    from azure.storage.blob import ContainerClient
    client = ContainerClient(f"https://{args.account}.blob.core.windows.net",
                             args.container, credential=AzureCliCredential(subscription=args.subscription))
    build(private=True)
    sync_files(client, args.upload_missing)
    publish_site(client)
