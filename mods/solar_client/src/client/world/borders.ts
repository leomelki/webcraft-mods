import { feature } from "../core/feature";
import { ACCENT, DEEP_ACCENT } from "../core/theme";
import { type Box, boxes, drawWhileOn, flat } from "./overlay";

export const borders = feature("borders");

const posts: Box[] = [], rails: Box[] = [];
for (const edge of [0, 16]) {
    for (const corner of [0, 16]) posts.push([edge - .03, -12, corner - .03, .06, 24, .06]);
    for (let level = -12; level <= 12; level += 2) {
        rails.push([edge - .015, level, 0, .03, .03, 16], [0, level, edge - .015, 16, .03, .03]);
    }
}
let postShape: ReturnType<typeof boxes>, railShape: typeof postShape;

drawWhileOn(borders, (layer, game) => {
    const lines = [
        flat(layer, game, postShape ??= boxes(posts), DEEP_ACCENT, .84),
        flat(layer, game, railShape ??= boxes(rails), ACCENT, .84)
    ];
    let x = NaN, y = NaN, z = NaN;
    return () => {
        const { player } = game, visible = !game.renderer.overlay.hudHidden;
        const nextX = Math.floor(player.x) & ~15, nextY = Math.floor(player.y) & ~1, nextZ = Math.floor(player.z) & ~15;
        const moved = nextX !== x || nextY !== y || nextZ !== z;
        x = nextX; y = nextY; z = nextZ;
        for (let i = 0; i < lines.length; i++) {
            if (moved) lines[i].teleport(x, y, z);
            lines[i].shown = visible;
        }
    };
});
