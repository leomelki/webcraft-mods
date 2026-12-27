import type { GameSession, SceneObject } from "webcraft/game";
import { feature } from "../core/feature";
import { ACCENT, DEEP_ACCENT } from "../core/theme";
import { drawWhileOn, dye, flat } from "./overlay";

export const light = feature("light");
const size = 11, cells = size * size;
/** A square on the floor of a cell. All marks share it, so the game draws them at once. */
const square = {
    positions: new Float32Array([.37, .012, .63, .63, .012, .63, .63, .012, .37, .37, .012, .37]),
    uvs: new Float32Array(8), indexes: [0, 1, 2, 0, 2, 3]
};

/** 0 is no mark, 1 a place that only the sky lights, 2 one where it is dark now. */
export function markAt({ world }: GameSession, x: number, y: number, z: number) {
    if (!world.isBlockColumnLoaded(x, z)) return 0;
    const { fullCube, opaque } = world.blockStates, floor = world.getBlockCompleteId(x, y - 1, z);
    if (!fullCube[floor] || !opaque[floor] || world.getBlockCompleteId(x, y, z) || world.getBlockCompleteId(x, y + 1, z)) return 0;
    return world.getRawLight(x, y, z) & 15 ? 0 : world.getLightLevel(x, y, z) <= 7 ? 2 : 1;
}

drawWhileOn(light, (layer, game) => {
    const marks: (SceneObject | undefined)[] = [], states = new Uint8Array(cells), painted = new Uint8Array(cells);
    let tick = -1, x = 0, y = 0, z = 0;
    function scan() {
        const { player } = game, nextX = Math.floor(player.x) - 5, nextY = Math.floor(player.y), nextZ = Math.floor(player.z) - 5;
        const moved = nextX !== x || nextY !== y || nextZ !== z;
        x = nextX; y = nextY; z = nextZ;
        // Fixed budget: 121 foot-level cells with headroom and both light channels.
        for (let i = 0; i < cells; i++) {
            const a = x + i % size, b = z + Math.floor(i / size), state = states[i] = markAt(game, a, y, b);
            let mark = marks[i];
            if (mark ? moved : state) (mark ??= marks[i] = flat(layer, game, square)).teleport(a, y, b);
            if (!state || painted[i] === state) continue;
            painted[i] = state;
            dye(mark, state === 2 ? DEEP_ACCENT : ACCENT, .76);
        }
    }
    return () => {
        // Blocks and light change with the ticks. The frames between them have nothing new.
        if (tick !== game.ticks) { tick = game.ticks; scan(); }
        const visible = !game.renderer.overlay.hudHidden;
        for (let i = 0; i < cells; i++) {
            const mark = marks[i];
            if (mark) mark.shown = visible && states[i] > 0;
        }
    };
});
