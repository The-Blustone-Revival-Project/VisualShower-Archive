# Maintaining the archive

## Build locally

Use Python 3.11+ from the repository root. Run `python scripts/build.py` for a self-contained metadata page and five adjacent CSV exports in `dist/public/`. The template reads the JSON embedded at build time. There is no database or external JavaScript dependency.

For an authorized private copy, supply your own files under `archive/<app>/<version>-<code>/` using the exact relative paths in the inventory. Keep split sets intact. Run `python scripts/build.py --private` to check file sizes and generate both `Archive.html` for offline use and `dist/private/index.html` for the server. The server build expects sibling `archive/` and `research/` paths. The builder does not copy binaries or verify local hashes. Check SHA-256 separately before trusting a local copy.

Keep the archive, generated output, private notes, credentials and deployment configuration out of Git. Serve only the intended output files. Serving the repository root exposes other local material.

## Configure private delivery

1. Create a dedicated private Azure Blob container. Disable anonymous access. Use the Blob endpoint with HTTPS and certificate validation. Do not use the static website endpoint.
2. On Azure Front Door Standard or Premium, create a dedicated endpoint and origin group. Enable the profile's system-assigned identity and grant **Storage Blob Data Reader** at the container scope. Configure [origin authentication](https://learn.microsoft.com/en-us/azure/frontdoor/origin-authentication-with-managed-identities) for Azure Storage with scope `https://storage.azure.com/.default`. The identity belongs to the profile. Restrict who can configure its other routes.
3. Create a custom domain with managed TLS. Add the Azure-provided DNS validation TXT record and point its CNAME directly at the endpoint hostname.
4. Before enabling the route, associate both the endpoint and custom domain on `/*` with a dedicated enabled WAF in Prevention mode. Use one enabled custom rule named `RestrictSocket` with action Block, variable SocketAddr, operator IPMatch and negation enabled. Supply only the two permitted public addresses with /32 and /128 prefixes. This checks the network peer. Anyone sharing an allowed egress address can access the site.
5. Link only the custom domain to the route. Disable the default domain link and caching. Redirect HTTP to HTTPS and forward over HTTPS. Set the origin path to the container prefixed by a slash. Overwrite the request header `x-ms-version` with `2023-11-03`. Rewrite only the root to `/index.html`. Set response headers for private no-store caching, nosniff, frame denial and no referrer.
6. Test the root, CSVs and a byte range of a known package on both allowed networks. Confirm a separate source address gets HTTP 403. Confirm anonymous Blob and default endpoint requests cannot fetch the same package. Repeat after policy or routing changes.

## Publish changes

Install Azure CLI, sign in with `az login` and obtain time-limited **Storage Blob Data Contributor** at the container scope. Substitute your own values.

```sh
python -m pip install azure-identity azure-storage-blob requests
python scripts/publish.py --subscription SUBSCRIPTION_ID --account ACCOUNT --container CONTAINER --upload-missing
```

The uploader checks the container is private. New package uploads require matching local SHA-256. Existing packages are checked by size and stored SHA-256 metadata, without downloading them again. A mismatch stops publication. The tool never replaces or deletes existing packages. It overwrites the five CSVs and then the HTML, verifying each by reading back its bytes. Omit `--upload-missing` for UI-only updates. Remove temporary write permissions after verification. Budget for storage, Front Door, WAF and traffic.

## Refresh the address pair

Temporary IPv6 addresses, VPNs and ISP changes can interrupt access. Determine both current public addresses on the intended connection and verify them independently. An Azure operator with policy read and write access can run the following preview even when the archive itself is unreachable.

```sh
python scripts/refresh_access.py --subscription SUBSCRIPTION_ID --group RESOURCE_GROUP --policy POLICY_NAME --ipv4 IPV4 --ipv6 IPV6
```

Review the target policy and addresses. Add `--apply` to replace both host entries. Avoid concurrent edits. Wait for propagation and repeat the access checks. Keep addresses out of source control and shared logs. No background process changes the allowlist.
