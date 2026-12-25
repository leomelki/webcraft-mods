# WebCraft Mods

Every package targets WebCraft 26.4.1. Open **Mods → Discover** to browse the collection or [download individual packages](https://github.com/leomelki/webcraft-mods/releases/latest).

| WebCraft | Mod | Package |
| --- | --- | --- |
| 26.4.1 | [Solar Client](docs/solar-client/) | `solar_client.wcmod` |
| 26.4.1 | [Steady View](mods/steady/) | `steady.wcmod` |

## Try Solar Client

Open the [installation and controls guide](docs/solar-client/). Press **Right Shift** to move HUD elements, then select **Mods** to customize them.

[![Solar Client feature browser](docs/solar-client/desktop.jpg)](docs/solar-client/)

## Try Steady View

Install **Steady View** from Discover. Sprint, then walk. The field of view stays steady. Increase **Movement zoom** to restore some or all of the usual effect.

For WebCraft 26.3 use the [archived Steady View ZIP](https://github.com/leomelki/webcraft-mods/releases/download/v1.0.0/steady.webmc.zip).

## Build locally

Use Python 3.11 or newer and Node.js 24 with npm. Solar Client uses the locked version of esbuild. After installing it, the build runs offline.

```sh
npm ci --include=dev --ignore-scripts
node --test tools/solar-layout.test.mjs
python3 -B -m unittest discover -s tools
python3 -B tools/catalog.py
```

Open `dist/` for the individual packages, generated catalog and SHA-256 checksums. On Linux run `(cd dist && sha256sum --check SHA256SUMS)` to check the files. Use a fresh output directory with `--output` if an old build contains packages you removed.

Every merge to main builds the complete collection. CI publishes the verified packages and one Discover index. The game reads [the current index](https://raw.githubusercontent.com/leomelki/webcraft-mods/discover/26.4.1/index.json) when players open Discover. A new game build is unnecessary. GitHub and browser caches can take a few minutes to refresh.

## Contribute

Read the [contribution guide](CONTRIBUTING.md) to add a mod or publish a release. Use [the security guide](SECURITY.md) for private reports. This collection and its tooling use the [MIT license](LICENSE).
