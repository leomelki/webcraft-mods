# Solar Client development

Solar is a client-only WebCraft mod. See the [build instructions](../../README.md#build-locally).

## Adding a feature

1. Add an entry to [core/catalog.ts](src/client/core/catalog.ts). The ID identifies the feature in the game and saved profiles. Keep it stable. The label is the name players see, and optional keywords help them find it. Set `on` only for features that should start enabled.
2. Call `feature(id)` once in the relevant module. Import that module from its area's entry point. [mod.ts](src/client/mod.ts) loads the areas before the menu.
3. Register settings with `feature.setting`, shortcuts with `feature.page.key`, and buttons with `feature.action`. The feature already has an enable switch and a toggle key. A setting's local name gets the feature ID as a prefix. Give a shortcut that needs its feature `ready: () => feature.on`, so other mods and the browser get the key while the feature is off.
4. Use [readout](src/client/core/readout.ts) for one line and [Widget](src/client/core/widget.ts) for custom HUD elements. Update the node’s desired size when the content changes. WebCraft measures all visible widgets after the tick, so individual readouts do not need to request a layout pass. For non-HUD work, `whileOn` in [core/moments.ts](src/client/core/moments.ts) subscribes only while enabled.
5. Add a gameplay test in [tests](tests). Check the enabled and disabled behavior, restore any changed settings and capture the result for visible changes. [catalog.ts](tests/catalog.ts) checks registration and shortcut ownership.

## Layout and rendering

[core/theme.ts](src/client/core/theme.ts) defines the shared palette, type sizes, component dimensions and transitions. Change the design there. Player preferences such as reduced motion, the game font and HUD controls stay in [menu/options.ts](src/client/menu/options.ts).

[menu/symbols.ts](src/client/menu/symbols.ts) contains the vector icons. [Brush](src/client/menu/Brush.ts) rasterizes them at the current display scale. The pause button imports its sun image directly. [menu/fonts.ts](src/client/menu/fonts.ts) registers both fonts once when the first menu atlas is requested. Keep the files and their license in [menu/assets](src/client/menu/assets).

[core/layout.ts](src/client/core/layout.ts) computes HUD positions without any game or renderer dependencies. The widget adapter supplies the desired size, visibility and saved anchor of each slot. A change to one of these inputs or to the viewport triggers a new layout. Saved positions take priority, and automatic positions are committed only after the fit is chosen. Keep the saved anchor immutable and use `Widget.move` to replace it.

[menu/geometry.ts](src/client/menu/geometry.ts) computes panel, list and settings bounds. [toolbar.ts](src/client/menu/toolbar.ts) and [settingsHeader.ts](src/client/menu/settingsHeader.ts) keep drawing and hit testing together.

[world/overlay.ts](src/client/world/overlay.ts) draws marks and lines in the world with `mod.scene`, in one flat color. `drawWhileOn` adds them with the feature and removes them with it. Several files may override the same game method. Each one calls `super`.

## Menu structure

- [SolarMenu](src/client/menu/SolarMenu.ts) owns navigation, input and the selected topic for one screen. [topics.ts](src/client/menu/topics.ts) handles filtering, ordering and search.
- [cards.ts](src/client/menu/cards.ts) renders the grid and compact list. [settings.ts](src/client/menu/settings.ts) builds the selected page using [controls.ts](src/client/menu/controls.ts).
- [Dialogs](src/client/menu/Dialogs.ts) owns modal input. [profiles.ts](src/client/menu/profiles.ts) saves and restores settings, bindings, layout, favorites and the custom crosshair. Waypoints belong to a world and dimension.
- [LayoutEditor](src/client/menu/LayoutEditor.ts) previews moves and commits the saved position on release. Temporary viewport adjustments leave that saved position intact.

## Release packaging

The [catalog builder](../../tools/catalog.py) validates the source and excludes tests and this guide from the download. [solar.mjs](../../tools/solar.mjs) performs the TypeScript transforms.

The release keeps the same module boundaries and public exports. It compiles ordinary client modules to minified ES modules. WebCraft needs the decorators and local parameter names in hook modules, so those stay in TypeScript. The feature, catalog and theme modules keep the setting overloads, feature IDs and color tuple types used by the hooks. When adding a shared type that a hook imports, check the release as well as the source folder.

The menu ships variable WOFF2 subsets of Roboto and Raleway. They keep the weight axis, printable ASCII, common punctuation and menu symbols. The system font covers other letters in player input. To expand coverage, start with the original Fontsource Latin files. Use FontTools to subset without hinting, preserve kerning and the weight axis, and rename the family and PostScript names to Solar Text and Solar Display. Keep both attribution notices and the shared license in `fonts-license.txt`. The 128 × 128 package icon uses an indexed PNG palette. These assets are checked in, so building Solar needs no font or image tools.

## Release verification

Run the [local checks and build](../../README.md#build-locally). In a WebCraft 26.4.1 development checkout, replace MODS_REPO with the absolute path to this repository.

```sh
node scripts/webmc-mods.mjs test MODS_REPO/mods/solar_client
node scripts/webmc-mods.mjs check MODS_REPO/dist/solar_client.wcmod
node scripts/webmc-mods.mjs test MODS_REPO/dist/solar_client.wcmod
```

The first command exercises gameplay. The archive has no test fixtures, so its game run checks startup. Follow the [player guide](../../docs/solar-client/) to verify the packaged controls.
