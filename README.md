# WebCraft Mods

A public collection of source packages for WebCraft 26.3, mod API 1. Each mod has its own folder, version and downloadable ZIP.

## Try Steady View

[Download Steady View](https://github.com/leomelki/webcraft-mods/releases/latest/download/steady.webmc.zip) or [read its two files](mods/steady).

1. In WebCraft 26.3 open **Mods → Import ZIP**. Pick the individual `.webmc.zip` asset from [Releases](https://github.com/leomelki/webcraft-mods/releases).
2. Review the files. Mods can change the game and your saves. Install only code you trust.
3. Choose **Trust and import**, then **Build & test**. Choose **Play** and switch between walking and sprinting. The camera should keep the same field of view.
4. To compare, open **Installed**, switch Steady View off and build again.

Steady View changes only the client. The game still uses your chosen field of view. The hook returns a neutral multiplier when movement would change it.

## Build locally

Use Python 3.11 or newer. The builder uses the standard library and runs without a network connection.

```sh
python3 -B -m unittest discover -s tools
python3 -B tools/catalog.py
```

Open `dist/` for the individual packages, generated catalog and SHA-256 checksums. On Linux run `(cd dist && sha256sum --check SHA256SUMS)` to check the files. Use a fresh output directory with `--output` if an old build contains packages you removed.

## Contribute

Read the [contribution guide](CONTRIBUTING.md) to add a mod or publish a release. Use [the security guide](SECURITY.md) for private reports. This collection and its tooling use the [MIT license](LICENSE).
