# SPDX-License-Identifier: GPL-3.0-only
"""Build the Entra-enabled catalog. Only --publish writes to the web container."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
from uuid import UUID

from build import ROOT, REPORTS, render

SITE = ROOT / "dist/site"
WEB = ROOT / "web"


def settings(raw):
    container = raw["container"]
    if not re.fullmatch(r"https://[a-z0-9]{3,24}\.blob\.core\.windows\.net/[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", container):
        raise ValueError("Expected an HTTPS Azure Blob container URL without credentials")
    return dict(container=container, clientId=str(UUID(raw["clientId"])),
                tenantId=str(UUID(raw["tenantId"])))


def page(config):
    config = settings(config)
    account = '<button id="identity" disabled>Sign in with Microsoft</button>'
    status = '<p id="access-state" role="status">Public catalog · Downloads require reader access.</p>'
    auth = ('<script id="entra" type="application/json">' + json.dumps(config)
            + '</script><script src="/auth.js" defer></script>')
    return (render().replace("<!--ACCOUNT-->", account).replace("<!--STATUS-->", status)
            .replace("<!--AUTH-->", auth)
            .replace('<meta name="robots" content="noindex,nofollow">', ''))


def build_site(config):
    subprocess.run([shutil.which("npm.cmd") or shutil.which("npm") or "npm", "run", "bundle"],
                   cwd=WEB, check=True)
    (SITE / "research").mkdir(exist_ok=True)
    for name in REPORTS:
        shutil.copyfile(ROOT / "research" / name, SITE / "research" / name)
    (SITE / "index.html").write_text(page(config), encoding="utf8")
    (SITE / "redirect.html").write_text(
        '<!doctype html><html lang="en"><meta charset="utf-8">'
        '<meta name="referrer" content="no-referrer"><title>Microsoft sign-in</title>'
        '<body>Completing sign-in…<script src="/bridge.js"></script></body></html>',
        encoding="utf8")
    for name in ["auth.js", "bridge.js"]:
        path = SITE / name
        licenses = "\n".join((WEB / "node_modules/@azure" / module / "LICENSE").read_text(encoding="utf8")
                             for module in ["msal-common", "msal-browser"])
        path.write_text("/*\n" + licenses + "\n*/\n" + path.read_text(encoding="utf8"), encoding="utf8")
    print(SITE)


def publish(config, subscription):
    from azure.identity import AzureCliCredential
    from azure.storage.blob import ContainerClient, ContentSettings
    target = config["container"] + "-web"
    client = ContainerClient.from_container_url(target, credential=AzureCliCredential(
        subscription=subscription))
    if client.get_container_properties().public_access:
        raise RuntimeError("Use a private web container with authenticated Front Door access")
    keys = [*("research/" + name for name in REPORTS), "bridge.js", "redirect.html",
            "auth.js", "index.html"]
    if any(item.name not in keys for item in client.list_blobs()):
        raise RuntimeError("Unexpected files in the web container")
    for key in keys:
        data = (SITE / key).read_bytes()
        mime = {".js": "text/javascript", ".html": "text/html", ".csv": "text/csv"}[Path(key).suffix]
        props = ContentSettings(content_type=mime + "; charset=utf-8", cache_control="no-store",
                                content_disposition="attachment" if key.endswith(".csv") else "inline")
        client.upload_blob(key, data, overwrite=True, validate_content=True, content_settings=props)
        if client.download_blob(key).readall() != data:
            raise RuntimeError(key)
        print("Verified", key)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("--publish", action="store_true")
    parser.add_argument("--subscription")
    args = parser.parse_args()
    if args.publish and not args.subscription:
        parser.error("--publish requires --subscription")
    config = settings(json.loads(args.config.read_text(encoding="utf-8-sig")))
    build_site(config)
    if args.publish:
        publish(config, args.subscription)
