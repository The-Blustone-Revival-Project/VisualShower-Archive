# Maintaining the archive

## Public catalog and restricted packages

Anyone can browse the catalog at [apk.vshower.com](https://apk.vshower.com/). To download a package, choose **Sign in with Microsoft**, select a reader account, then open a release and choose **Download**. Allow popups for the site. When prompted, review the Azure Storage delegated permission. Tenant consent policies may require an administrator. The archive cannot grant access by itself.

The site checks one known file with HEAD after sign-in. Every GET is independently authorized by Azure Storage. Downloading a large bundle streams it to the selected file in browsers supporting the File System Access API. Other browsers buffer the file before saving. Use a desktop browser with sufficient memory. Keep the tab open until the transfer finishes.

**Sign out** clears the app's session in that tab. Microsoft may remember the account for other apps. Sign-out does not delete downloaded files.

## Reader administration

Use a Microsoft Entra security group with **Storage Blob Data Reader** assigned at the package container scope. Add or remove members in Entra. Only add guest identities if they are intended readers. Check other direct, inherited and group-based data roles when revoking access. Changes can take time to propagate. Sign out of the site and back in to refresh group claims.

The app is single-tenant and uses MSAL Browser with authorization code and PKCE. Its delegated Azure Storage permission is `user_impersonation`. This permission can act with the signed-in user's existing Storage rights. Keep reader privileges narrow and protect writes to the website as carefully as production code. The website sends tokens only to the configured HTTPS Blob origin. No client secret, account key, SAS or application data role is needed. A tenant-wide admin consent grant is not part of the deployment.

## Build modes

- For offline research, run `python scripts/build.py` with Python 3.11+. Open `dist/public/index.html`. Keep the research folder beside it.
- For an authorized local collection, provide the binaries at the inventory paths and run `python scripts/build.py --private`. Open `Archive.html` in the repository root. The size check does not replace SHA-256 verification. Never serve the repository root or deploy this private build to the public site.
- For the hosted site use the steps below. The hosted build adds sign-in to the metadata catalog. All files under the web origin must be suitable for public disclosure.

## Reproduce the Azure deployment

1. Create two private Blob containers in the same storage account. If the package container is named `archive`, the web container must be `archive-web`. Keep anonymous blob reads disabled for both. Ensure the Blob service is reachable from readers' networks.
2. Assign the [container-scoped data role](https://learn.microsoft.com/en-us/azure/storage/blobs/assign-azure-role-data-access) to the reader group. Give the Front Door profile identity **Storage Blob Data Reader** exclusively on the web container for this site. Verify it has no access to packages, including via inherited roles.
3. Use a dedicated Front Door Standard endpoint, domain, route and origin group. Configure managed TLS, a direct CNAME and validation TXT. Set the Blob service hostname for origin and host header, require certificate validation and HTTPS, and use [managed identity origin authentication](https://learn.microsoft.com/en-us/azure/frontdoor/origin-authentication-with-managed-identities) with scope `https://storage.azure.com/.default`. Route `/*` to the web container path only. Disable the default hostname link and caching. Redirect HTTP to HTTPS, overwrite the origin request header `x-ms-version` with `2023-11-03` and rewrite only the root to `/index.html`. Use no-store, nosniff, no-referrer and SAMEORIGIN framing. The sign-in bridge needs same-origin framing.
4. Register an Entra single-tenant SPA with the exact HTTPS redirect URI ending in `/redirect.html` and the site root as the return URL. Add the delegated Azure Storage permission above. The [MSAL bridge](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/redirect-bridge) must load directly without rewriting to the homepage.
5. In Blob service CORS, allow the exact HTTPS site origin, GET, HEAD and OPTIONS, headers `authorization,x-ms-version,x-ms-date,range,if-match` and exposed headers `content-length,content-range,etag,x-ms-error-code`. Preserve any existing rules. CORS is service-wide. [Azure Storage](https://learn.microsoft.com/en-us/rest/api/storageservices/authorize-with-azure-active-directory) enforces access independently.
6. When migrating from a private website, keep the network restriction until the new route serves the catalog, Front Door has lost package access and a known package returns 404 through the site. Remove only the obsolete site restriction. Recheck from a previously blocked address.

## Publish a site update

Install Node.js 22 or newer, Python 3.11+ and Azure CLI. Create an ignored local JSON file such as `private/site.json` using the SPA's public identifiers and the private package container URL. All three values are embedded in the page.

```json
{
  "clientId": "YOUR-APPLICATION-UUID",
  "tenantId": "YOUR-DIRECTORY-UUID",
  "container": "https://ACCOUNT.blob.core.windows.net/archive"
}
```

Run from the project root. A build alone requires no cloud credentials.

```sh
npm --prefix web ci --ignore-scripts
python -m unittest discover -s tests
node --test tests/auth.test.cjs
python scripts/site_builder.py private/site.json
```

To publish, use temporary **Storage Blob Data Contributor** on the web container only. Sign in with `az login`. Review the site config before writing.

```sh
python -m pip install azure-identity azure-storage-blob
python scripts/site_builder.py private/site.json --subscription SUBSCRIPTION_ID --publish
```

The tool builds the scripts locally, uploads the five research tables, sign-in bridge, authentication script and homepage, and compares all nine blobs byte-for-byte. It refuses unexpected files and anonymous containers. Remove temporary write access after verification.

For **package maintenance only**, obtain write access separately on the package container. The following command adds missing packages with matching local SHA-256, checks sizes and stored SHA-256 metadata, and never replaces existing packages. Omit the final flag for read-only checks.

```sh
python scripts/publish.py --subscription SUBSCRIPTION_ID --account ACCOUNT --container archive --upload-missing
```

## Acceptance checks

- An anonymous visitor can view the catalog, bridge and CSV exports. A package path on the website returns 404. The anonymous private blob request fails.
- A reader can sign in and download bytes matching the inventory. A tenant account lacking a data role cannot read them.
- Test logout, account switching and permission removal. Use a fresh browser session after RBAC propagation. Never share access tokens, browser storage or private backup URLs in issue reports.
