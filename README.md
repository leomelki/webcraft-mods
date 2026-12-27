# WebCraft Mods

Open **Mods ? Discover** in WebCraft 26.4.1 or [download the packages](https://github.com/leomelki/webcraft-mods/releases/latest). Open **Files → Packages** in Studio to import a `.wcmod` file. Review its code before installing.

| Mod | Package |
| --- | --- |
| [Solar Client](docs/solar-client/) | `solar_client.wcmod` |
| [Steady View](mods/steady/) | `steady.wcmod` |

## Try Solar Client

Open the [installation and controls guide](docs/solar-client/). Press **Right Shift** to move HUD elements, then select **Mods** to customize them.

[![Solar Client feature browser](docs/solar-client/desktop.jpg)](docs/solar-client/)

## Try Steady View

Enable **Steady View**. Sprint, then walk. The field of view stays steady. Increase **Movement zoom** to restore some or all of the usual effect.

## Build locally

Use Python 3.11 or newer and Node.js 24 with npm. Solar Client uses the locked version of esbuild. After installing it, the build runs offline.

```sh
npm ci --include=dev --ignore-scripts
node --test tools/solar-layout.test.mjs
python3 -B -m unittest discover -s tools
python3 -B tools/catalog.py
```

Open `dist/` for the individual packages, generated catalog and SHA-256 checksums. On Linux run `(cd dist && sha256sum --check SHA256SUMS)` to check the files. Use a fresh output directory with `--output` if an old build contains packages you removed.

Every merge to main builds the complete collection. CI publishes the verified packages, checksums and [Discover index](https://raw.githubusercontent.com/leomelki/webcraft-mods/discover/26.4.1-api2/index.json). The index is identical to the release catalog. Reopen Mods to pick up changes after the browser and GitHub caches refresh.

## Contribute

Read the [contribution guide](CONTRIBUTING.md) to add a mod or publish a release. Use [the security guide](SECURITY.md) for private reports. This collection and its tooling use the [MIT license](LICENSE).
