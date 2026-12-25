import BlockInteractionGeometry from "/js/mc/renderer/interaction/BlockInteractionGeometry";
import { feature } from "../core/feature";
import { ACCENT, DEEP_ACCENT } from "../core/theme";
import { Overlay } from "./overlay";

export const borders = feature("borders");

function rails() {
    const cube = BlockInteractionGeometry.cube();
    const positions: number[] = [], colors: number[] = [];
    function beam(x: number, y: number, z: number, w: number, h: number, d: number) {
        const color = h > 1 ? DEEP_ACCENT : ACCENT;
        for (let i = 0; i < cube.positions.length; i += 3) {
            // Strip order for each quad.
            const j = i % 12 === 6 ? i + 3 : i % 12 === 9 ? i - 3 : i;
            positions.push(x + w * cube.positions[j], y + h * cube.positions[j+1], z + d * cube.positions[j+2]);
            colors.push(color[0], color[1], color[2], .84);
        }
    }
    for (const edge of [0, 16]) {
        for (const corner of [0, 16]) beam(edge - .03, -12, corner - .03, .06, 24, .06);
        for (let level = -12; level <= 12; level += 2) {
            beam(edge - .015, level, 0, .03, .03, 16);
            beam(0, level, edge - .015, 16, .03, .03);
        }
    }
    return { positions: new Float32Array(positions), colors: new Float32Array(colors), uvs: new Float32Array(colors.length / 2) };
}

let geometry: ReturnType<typeof rails>;
export const railsOverlay = new Overlay(borders, ({ player }, overlay) => {
    geometry ??= rails();
    overlay.show(geometry, Math.floor(player.x) & ~15, Math.floor(player.y) & ~1, Math.floor(player.z) & ~15);
});
