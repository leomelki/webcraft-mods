import type WebMC from "/js/mc/WebMC";
import ChunkCoordinates from "/js/mc/world/ChunkCoordinates";
import type { HudDrawing } from "webcraft";
import { feature } from "../core/feature";
import { on } from "../core/moments";
import { Widget } from "../core/widget";
import { ACCENT, DEEP_ACCENT, HUD_BACKGROUND, HUD_TEXT, type Color } from "../core/theme";

export const surface = feature("surface");
export { borders } from "./borders";
export { light } from "./light";
const WATER: Color = [.19,.4,.65,1], GRASS: Color = [.41,.61,.32,1], WOOD: Color = [.18,.41,.26,1],
    ROCK: Color = [.46,.47,.51,1], EARTH: Color = [.56,.38,.28,1], SNOW: Color = [.85,.9,1,1];
function shade(name: string) {
    if (name.includes("water") || name.includes("kelp")) return WATER;
    if (name.includes("lava")) return DEEP_ACCENT;
    if (/leaves|log|stem/.test(name)) return WOOD;
    if (/grass|moss|fern|flower/.test(name)) return GRASS;
    if (/sand|birch/.test(name)) return HUD_TEXT;
    if (/snow|ice/.test(name)) return SNOW;
    if (/dirt|mud|wood|planks/.test(name)) return EARTH;
    return ROCK;
}
const size = 33, mid = 16;
let x = 0, z = 0, yaw = 0, cursor = 0, dim: number, world: WebMC["world"];
on("left", () => { world = undefined; });
surface.enabled.onChange(() => { world = undefined; });
const colors: Color[] = [], xs = new Int32Array(size * size), zs = new Int32Array(size * size);
const index = (x: number, z: number) => ((x % size + size) % size) + ((z % size + size) % size) * size;
function scan(game: WebMC) {
    let changed = false;
    if (game.world !== world || dim !== game.world.dimension) {
        world = game.world;
        dim = world.dimension;
        colors.length = 0;
        changed = true;
    }
    const oldX = x, oldZ = z, oldYaw = yaw;
    x = Math.floor(game.player.x);
    z = Math.floor(game.player.z);
    yaw = game.player.yaw * Math.PI / 180;
    // At most 64 columns, with a second bound on work in tall worlds.
    let budget = 2048;
    for (let n = 0; n < 64 && budget >= world.maxY - world.minY; n++) {
        const i = cursor++ % (size * size), a = x + i % size - mid, b = z + Math.floor(i / size) - mid;
        const slot = index(a, b), col = world.colmuns[ChunkCoordinates.columnId(a >> 4, b >> 4)];
        if (xs[slot] !== a || zs[slot] !== b) changed = true;
        xs[slot] = a;
        zs[slot] = b;
        let next: Color | undefined;
        for (let y = world.maxY - 1; col?.loaded && y >= world.minY; y--) {
            budget--;
            const chunk = col.chunks[(y >> 4) - world.minSection];
            if (!chunk || chunk.isEmpty()) { y &= ~15; continue; }
            const state = world.getBlockCompleteId(a, y, b);
            if (!state) continue;
            const name = world.blockStates.name(state);
            if (name.endsWith("_air")) continue;
            next = shade(name);
            break;
        }
        if (next !== colors[slot]) { colors[slot] = next; changed = true; }
    }
    return changed || oldX !== x || oldZ !== z || oldYaw !== yaw;
}
const home = { ax: 1, ay: 0, x: -4, y: 1, scale: 1 };
new Widget(surface, home, ui => ui.draw(70, 70, d => {
    d.rect(0, 0, 70, 70, HUD_BACKGROUND);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
        const a = x + i - mid, b = z + j - mid, slot = index(a, b), c = colors[slot];
        if (c && xs[slot] === a && zs[slot] === b) d.rect(2 + i * 2, 2 + j * 2, 2, 2, c);
    }
    d.line(35, 35, 35 - Math.sin(yaw) * 7, 35 + Math.cos(yaw) * 7, ACCENT, 2);
    d.rect(33, 33, 4, 4, HUD_TEXT);
    d.rect(34, 0, 2, 3, DEEP_ACCENT);
}), { tick(node, game) { if (scan(game)) (node as HudDrawing).redraw(); } });
