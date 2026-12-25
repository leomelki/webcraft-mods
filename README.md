# WebCraft Mods

Choose a package for your version of WebCraft. Each mod has its own source folder and version.

| WebCraft | Mod | Package |
| --- | --- | --- |
| 26.4.1 | [Solar Client](docs/solar-client/) | `solar_client.wcmod` |
| 26.3 | [Steady View](mods/steady/) | `steady.webmc.zip` |

## Try Solar Client

Open the [installation and controls guide](docs/solar-client/). Press **Right Shift** to move HUD elements, then select **Mods** to customize them.

[![Solar Client feature browser](docs/solar-client/desktop.jpg)](docs/solar-client/)

## Try Steady View

[Download Steady View](https://github.com/leomelki/webcraft-mods/releases/latest/download/steady.webmc.zip) or [read its two files](mods/steady).

1. In WebCraft 26.3 open **Mods → Import ZIP**. Pick the individual `.webmc.zip` asset from [Releases](https://github.com/leomelki/webcraft-mods/releases).
2. Review the files. Mods can change the game and your saves. Install only code you trust.
3. Choose **Trust and import**, then **Build & test**. Choose **Play** and switch between walking and sprinting. The camera should keep the same field of view.
4. To compare, open **Installed**, switch Steady View off and build again.

Steady View changes only the client. The game still uses your chosen field of view. The hook returns a neutral multiplier when movement would change it.

## Build locally

Use Python 3.11 or newer and Node.js 24 with npm. Solar Client uses the locked version of esbuild. After installing it, the build runs offline.

```sh
npm ci --include=dev --ignore-scripts
node --test tools/solar-layout.test.mjs
python3 -B -m unittest discover -s tools
python3 -B tools/catalog.py
```

Open `dist/` for the individual packages, generated catalogs and SHA-256 checksums. On Linux run `(cd dist && sha256sum --check SHA256SUMS)` to check the files. Use a fresh output directory with `--output` if an old build contains packages you removed.

The builder writes the 26.4.1 index to `catalog.json` and keeps the 26.3 entries in `catalog-26.3.json` when both versions are present.

## Contribute

Read the [contribution guide](CONTRIBUTING.md) to add a mod or publish a release. Use [the security guide](SECURITY.md) for private reports. This collection and its tooling use the [MIT license](LICENSE).
