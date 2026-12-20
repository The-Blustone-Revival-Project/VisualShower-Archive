# VisualShower Android archive

A preservation catalog by **[The Blustone Revival Project](https://github.com/The-Blustone-Revival-Project)**. Search Android releases by package, version or version code, trace historical notices, and compare a copy you own with the recorded file hashes.

The public build works offline and contains metadata only. The project keeps the Android packages in a separate, access-controlled collection.

## Browse the catalog

[Open the live catalog](https://apk.vshower.com/). Anyone can browse the research. Designated readers can sign in with Microsoft for direct Azure Storage downloads. The downloadable offline catalog works without sign-in.

Use Python 3.11 or newer. No packages or server are needed for the public build.

```sh
python scripts/build.py
python -m unittest discover -s tests
```

Open **dist/public/index.html**. Select a release for file details, use the timeline to compare evidence, or export the research tables. Following external sources requires internet access.

## Collection at a glance

| Title | Android package | Releases | Signing group |
| --- | --- | ---: | --- |
| Blustone | com.vshower.prd_sr | 25 | A |
| MON BLAST! | com.vshower.prd_pf | 16 | A |
| AntHolic | com.vshower.prd_at | 6 | A |
| White Island | com.vshower.wifhd.ww | 20 | B |
| White Island KR | com.vshower.wifhd.kr | 1 | B |
| Beyond the Bounds | com.vshower.btba | 8 | B |

The 76 distinct package and version-code pairs occupy 87 files totaling 27,399,200,534 bytes. A bundle can contain many APKs. Some releases are incomplete, including the base-only copy of Blustone 2.0.9.1. The catalog makes no claim that a release can be installed or played.

## Find your way around

- [Research guide](docs/research.md) explains sources, evidence quality, gaps and how to verify a copy.
- [File inventory](research/files.csv) and [signature records](research/signatures.csv) distinguish file identity from signer identity.
- [Timeline](research/timeline.csv), [publisher titles](research/titles.csv) and [unavailable listings](research/listings.csv) document leads.
- [Web source](web/) contains the HTML template, CSS and JavaScript. [Build tools](scripts/) assemble the catalog and support authenticated downloads.
- [Operations guide](docs/operations.md) covers local archives, Azure publishing and reader access.

For corrections, include the package ID, version evidence and a public source where possible. Keep binaries, personal information, private links and credentials out of issues and patches.

## License and credits

The project's original software, documentation and research compilation are licensed under [GNU GPL version 3 only](LICENSE) to the extent copyright applies. See [credits and scope](NOTICE.md) for third-party sources and exclusions.
