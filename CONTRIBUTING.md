# Contributing to WebCraft Mods

## Add a package

1. Fork the repo, branch from `main` and create `mods/<id>/`. Use a unique lowercase ID starting with a letter, up to 48 characters including digits, underscores and hyphens.
2. For 26.3 use [Steady View](mods/steady) as a working example. Put `mod.json` and the files it references directly in your folder. Keep the ID identical to the folder name. Set `game` to `26.3`, `api` to `1` and `scope` to `client`, `server` or `both`.
   For 26.4.1 client mods, follow [Solar Client](mods/solar_client). Use lowercase letters, digits and underscores for the ID. Set the game version, authors and MIT license in the manifest. Omit the old API and scope fields. Put the entry point in `src/client/mod.ts` and gameplay tests under `tests/`.
3. Give the mod a short display name and a description that tells a player how to try it. Start at `1.0.0`. Use stable three-part versions and increase the version when changing any files in an existing mod.
4. Add one entry to [catalog.json](catalog.json) with `id`, `author` and `category`. It determines display order. Versions, names and descriptions come from each manifest. Keep author and category labels under 65 characters.
5. Run the tests and packaging commands in the [README](README.md). Open the matching package in Studio. Run **Validate**, **Build & test** and **Play** in a disposable project. Repeat with the mod disabled. Include reproduction steps in your pull request.

## Files and review

- For 26.3 client hooks, export a named handler in `client.ts`. For server hooks, use `server.rs`. Studio's **Tools → Browse mixin targets** lists supported targets. Use the smallest scope that covers the change.
- Place resources under `assets/<id>/` or `data/<id>/`. Use LF for text. Each file may be up to 2 MiB. Keep each package within 8 MiB uncompressed and 1,024 files including its license.
- Submit source files. Keep generated archives, build dependencies, credentials, game sources and third-party assets without redistribution permission out of the repo. The builder adds `LICENSE.txt` to every package.
- Keep a change focused on one mod. Explain dependencies, conflicts, world changes and any network behavior. Submit your own code under MIT. Include the license and origin of any redistributable third-party fonts. Keep screenshots outside the mod folder.
- CI checks structure, versions and archive creation without loading handlers. Only Studio can verify targets against the game and exercise behavior. Maintainers review every file and test changes before recommending a package.

## Maintainer release

Merge reviewed changes after **Verify packages** passes. Tag a commit on `main` with a new collection version such as `v1.1.0` and push that tag. The tag workflow verifies the commit, builds the packages and publishes the release with its catalog and checksums. Never replace a released asset or reuse a tag. Fix mistakes in a new version.

A collection release is available immediately for manual import. Discover uses a separately approved release. Publishing a tag does not automatically change any player's project.
