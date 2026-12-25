# Contributing to WebCraft Mods

## Add a package

1. Fork the repo, branch from `main` and create `mods/<id>/`. Use a unique lowercase ID starting with a letter, up to 48 characters including digits and underscores.
2. Target WebCraft 26.4.1. Follow [Steady View](mods/steady) for a client hook or [Solar Client](mods/solar_client) for a larger client mod. Set the ID to the folder name and include the game version, authors and MIT license. Put the entry point in `src/client/mod.ts` and gameplay tests under `tests/`.
3. Give the mod a short display name and a description that tells a player how to try it. Start at `1.0.0`. Use stable three-part versions and increase the version when changing any files in an existing mod.
4. Add one entry to [catalog.json](catalog.json) with `id`, `author` and `category`. It determines display order. Versions, names and descriptions come from each manifest. Keep author and category labels under 65 characters.
5. Run the tests and packaging commands in the [README](README.md). Open the matching package in Studio. Run **Validate**, **Build & test** and **Play** in a disposable project. Repeat with the mod disabled. Include reproduction steps in your pull request.

## Files and review

- Place resources under `assets/<id>/` or in an `assets/` directory inside `src/client/`. Use LF for text. Each file may be up to 2 MiB. Keep each package within 8 MiB uncompressed and 1,024 files including its license.
- Submit source files. Keep generated archives, build dependencies, credentials, game sources and third-party assets without redistribution permission out of the repo. The builder adds `LICENSE.txt` to every package.
- Keep a change focused on one mod. Explain dependencies, conflicts, world changes and any network behavior. Submit your own code under MIT. Include the license and origin of any redistributable third-party fonts. Keep screenshots outside the mod folder.
- CI checks structure, versions and archive creation without loading handlers. Only Studio can verify targets against the game and exercise behavior. Maintainers review every file and test changes before recommending a package.

## Publication

Review code, asset licenses and gameplay before merging. Each push to main automatically publishes the verified 26.4.1 packages, catalog and checksums under a new collection tag. Pull requests and manual runs only build test artifacts. CI also publishes the browser feed in one fast-forward push to the generated `discover` branch. Only the release job writes this branch. Protect both main and discover from unreviewed changes. Keep previous files under `26.4.1/packages/` so cached listings can still download exactly the reviewed bytes. To withdraw a package remove its folder and catalog entry on main. Existing installs are unaffected.

Check the feed locally with `python3 -B tools/discover.py dist site` after building into a clean dist directory. Keep generated files out of main. Fix mistakes with a new package version and merge. Keep existing releases available.
