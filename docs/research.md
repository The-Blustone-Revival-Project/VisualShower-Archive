# Reading the evidence

A release is one Android package ID and integer manifest version code. A version name is a display label and may repeat. We kept the original bundle when available and indexed separately preserved APKs, including base and configuration splits. We avoided duplicate advertised versions during acquisition, so store-specific variants can be missing.

## From discovery to verification

1. Search by package, publisher and regional title. Compare listings with the publisher's pages and archived announcements. A shared signing certificate can suggest a related application.
2. Inspect the Android manifest for the actual package, version name and version code. Retain the original bytes. Record the source and distinguish a catalog or backup date from a release date.
3. Compute SHA-256 over each stored file. Verify each APK with Android SDK Build Tools 35.0.0, including individual APK members inside XAPK containers. The collection was inspected without launching the games.
4. Compare the signer's certificate fingerprint and the publisher evidence. A matching signer alone cannot establish ownership, safety or completeness.

For an independent comparison, run these commands on a local APK with Android SDK tools on PATH.

```sh
apkanalyzer manifest application-id example.apk
apkanalyzer manifest version-name example.apk
apkanalyzer manifest version-code example.apk
apksigner verify --print-certs example.apk
python -c "import hashlib; print(hashlib.file_digest(open('example.apk','rb'),'sha256').hexdigest())"
```

Compare the last result with **SHA-256** in [files.csv](../research/files.csv). Compare the signer digest from apksigner with **Certificate SHA-256**. For an XAPK, hash the whole container and verify each APK member separately. In [signatures.csv](../research/signatures.csv), an exclamation mark separates the bundle path and member name. The 207 checks include separately stored copies of some members.

Signing groups in the README use these certificate SHA-1 fingerprints for catalog lookup. Use SHA-256 for file comparisons.

| Group | Certificate SHA-1 |
| --- | --- |
| A | `816A48FE5524E6C8EC06EF6E76EDBE461FA826F1` |
| B | `E50513FA9FF2428EAA6B6E40C67E0F262B0454DF` |

## Timeline and gaps

The UTF-8 [timeline](../research/timeline.csv) distinguishes four kinds of evidence. Empty dates are unknown. Archived entries point to a representative file. Join by package and code to find every companion file.

| Evidence | Interpretation |
| --- | --- |
| Archived | A preserved file with manifest evidence. Twenty Blustone releases came from APKPure, one from PDA Life and four from existing backups, including a community split set. APKPure supplied 51 additional releases across the other packages. |
| Notice | A dated version mention on an archived English, Korean or Japanese board. The 165 mentions cover 86 distinct names. Previews, delays, iOS updates and repeated notices can all appear. Links may point to a board listing. |
| Publisher | A publisher page listing Android. The [title index](../research/titles.csv) covers 21 pages across platforms, 13 mentioning Android. A related package can be a later edition, as with AntHolic. |
| Listing | An advertised version without a verified local copy. [Blustone listing checks](../research/listings.csv) record download outcomes. A missing link does not establish that a release was withdrawn. |

The search also covered regional stores, archived software and the [AndroZoo public index](https://androzoo.uni.lu/api_doc). An index code alone cannot establish a version name. Store variants can share a code while differing in file hash. Raw index matches, personal backup references and private notes are excluded. The search remains incomplete, especially for unrelated package names or additional signing keys.

When adding evidence, preserve the distinction between a lead and a verified release. Update the CSV files, run the tests and rebuild. Review all changed fields for personal details and private URLs before publishing.
