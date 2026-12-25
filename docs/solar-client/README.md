# Solar Client

Arrange your HUD, draw a crosshair and save places in your singleplayer world. Solar Client 1.0.0 runs on WebCraft 26.4.1 and needs no other mods.

## Install and open

1. Choose `solar_client.wcmod` from a [release](https://github.com/leomelki/webcraft-mods/releases) that includes Solar Client, or [build it locally](../../README.md#build-locally).
2. In a WebCraft 26.4.1 Studio project, use **Files → Packages** to import the file. Review the source before trusting it. Run **Validate**, **Build & test**, then **Play**.
3. Press **Right Shift** to arrange the HUD. Choose **Mods** to browse features. You can also open **Solar Client** from the pause menu.

![Solar Client feature cards with search, switches and saved profiles](desktop.jpg)

Use the switch below a card to enable it. **Options** opens its settings. Use **Save as new profile** to keep a second setup with its own layout, bindings, favorites and crosshair.

## Move a readout

Drag the FPS readout toward the center. The guide shows when it lines up. Release to save the position. Resize the window and return it to its original size to check that the placement survives. Select **Reset** to return a widget to automatic placement.

![The FPS readout aligned to the center guide above the hotbar](guides.jpg)

## Mark a place

Open **Waypoints**, switch it on, choose **Here**, enter a name and choose **Add**. Walk away to see the distance change. Press **N** to return to the list. Each world and dimension has its own points, shared across your profiles.

![Waypoint settings showing the coordinate fields, color choices and active point](waypoints.jpg)

## Draw a crosshair

Find **Crosshair** in the search bar, enable it and choose **Options → Open the editor**. Pick a color and draw on the grid. The four backgrounds show how the pixels look against light and dark terrain. **Clear** erases the drawing.

![Crosshair editor with a custom diagonal line and size, gap and opacity controls](crosshair-editor.jpg)

## Camera shortcuts

| Default key | Action |
| --- | --- |
| Hold **C** | Zoom. Scroll to adjust the magnification without changing hotbar slots. |
| Hold **V** | Look around without changing your walking direction. Release to return to your view. |

If another mod uses the same keys, change the bindings or disable the overlapping feature. For overlapping HUD elements, choose **Edit HUD layout** and move one of them.

## Data and compatibility

Solar saves settings, profiles and waypoints in mod storage. It adds no blocks, items or server rules. The optional **Auto Text Hot Key** sends your configured message through game chat when you press its shortcut. It skips empty messages and slash commands. The mod uses no external service.

To remove the interface, disable Solar Client in **Mods** and rebuild. The 26.3 ZIP packages in this collection use an older API and cannot be combined with this mod.

## Source and credits

- [Source and gameplay tests](../../mods/solar_client) · [Development guide](../../mods/solar_client/DEVELOPMENT.md)
- Solar Client code uses the [MIT license](../../LICENSE). Solar Text and Solar Display are subsets of Roboto and Raleway from Fontsource. See the [copyright notices and SIL Open Font License](../../mods/solar_client/src/client/menu/assets/fonts-license.txt).
