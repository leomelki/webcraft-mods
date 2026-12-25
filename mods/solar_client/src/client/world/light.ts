import { feature } from "../core/feature";
import { ACCENT, DEEP_ACCENT } from "../core/theme";
import { Overlay } from "./overlay";

export const light = feature("light");
const size = 11, cells = size * size;
const states = new Uint8Array(cells);
const geometry = { positions: new Float32Array(cells * 12), colors: new Float32Array(cells * 16), uvs: new Float32Array(cells * 8) };

// One quad per cell. Unmarked cells collapse to a point. Only upload changed buffers.
function mark(index: number, state: number, x: number, z: number) {
    states[index] = state;
    const pos = geometry.positions;
    if (!state) { pos.fill(0, index * 12, index * 12 + 12); return; }
    const color = state === 2 ? DEEP_ACCENT : ACCENT;
    for (let i = 0; i < 4; i++) {
        const vertex = index * 4 + i;
        pos[vertex * 3] = x + (i % 2 ? .63 : .37);
        pos[vertex * 3 + 1] = .012;
        pos[vertex * 3 + 2] = z + (i < 2 ? .63 : .37);
        geometry.colors.set(color, vertex * 4);
        geometry.colors[vertex * 4 + 3] = .76;
    }
}

export const floorMarks = new Overlay(light, ({ player, world }, overlay) => {
    const x = Math.floor(player.x), z = Math.floor(player.z), y = Math.floor(player.y);
    const blocks = world.blockStates;
    let dirty = false, any = false;
    // Fixed budget: 121 foot-level cells with headroom and both light channels.
    for (let i = 0; i < cells; i++) {
        const dx = i % size - 5, dz = Math.floor(i / size) - 5, a = x + dx, b = z + dz;
        let state = 0;
        if (world.isBlockColumnLoaded(a, b)) {
            const floor = world.getBlockCompleteId(a, y - 1, b);
            if (blocks.fullCube[floor] && blocks.opaque[floor] && !world.getBlockCompleteId(a, y, b) &&
                !world.getBlockCompleteId(a, y + 1, b)) {
                if (!(world.getRawLight(a, y, b) & 15)) state = world.getLightLevel(a, y, b) <= 7 ? 2 : 1;
            }
        }
        if (state) any = true;
        if (states[i] !== state) { mark(i, state, dx, dz); dirty = true; }
    }
    if (!any) overlay.hide();
    else overlay.show(geometry, x, y, z, dirty);
});
