import { Mixin, rgba, WrapValue } from "webcraft";
import { BlockInteractionRenderer, type BlockTarget, type SceneObject } from "webcraft/game";
import { feature } from "../core/feature";
import { boxes, drawWhileOn, dye, flat } from "../world/overlay";

const outline = feature("outline");
const percent = (value: number) => value + "%";
const color = outline.setting("color", { label: "Colour", default: "#ffc252", color: true });
const opacity = outline.setting("opacity", { label: "Opacity", default: 85, min: 0, max: 100, step: 5, format: percent });
const width = outline.setting("width", { label: "Width", default: 3, min: 1, max: 12, step: .5, format: value => value + "×" });
const fill = outline.setting("fill", { label: "Fill the sides", default: 0, min: 0, max: 60, step: 5, format: percent });

/** The lines of the game lie this far outside a block, and are twice as wide. */
const INSET = .002;
let revision = 0;
for (const setting of [color, opacity, width, fill]) setting.onChange(() => { revision++; });

@Mixin
class NoOwnOutline extends BlockInteractionRenderer {
    // Without a target the game draws no outline. Cracks have a target of their own.
    @WrapValue(BlockInteractionRenderer, "render", "target =")
    solar_target(original: () => BlockTarget | null) { return outline.on ? null : original(); }
}

drawWhileOn(outline, (layer, game) => {
    const cube = boxes([[0, 0, 0, 1, 1, 1]]), sides = flat(layer, game, cube);
    const lines = Array.from({ length: 12 }, () => flat(layer, game, cube));
    /** The corner of the outline, then its size. */
    const place = new Float64Array(6), beam = new Float64Array(6);
    let painted = -1;

    /** Take over the place of the target. Returns whether that changed something. */
    function follow({ x, y, z, bounds }: BlockTarget) {
        const { minX, minY, minZ } = bounds, left = x + minX - INSET, bottom = y + minY - INSET, back = z + minZ - INSET;
        const wide = bounds.maxX - minX + 2 * INSET, high = bounds.maxY - minY + 2 * INSET, deep = bounds.maxZ - minZ + 2 * INSET;
        if (place[0] === left && place[1] === bottom && place[2] === back && place[3] === wide && place[4] === high && place[5] === deep) return false;
        place[0] = left; place[1] = bottom; place[2] = back;
        place[3] = wide; place[4] = high; place[5] = deep;
        return true;
    }
    /** Lay a cube over a part of the block. The numbers of the part are shares of the whole. */
    function lay(object: SceneObject, part: Float64Array) {
        object.teleport(place[0] + part[0] * place[3], place[1] + part[1] * place[4], place[2] + part[2] * place[5]);
        object.scale(part[3] * place[3], part[4] * place[4], part[5] * place[5]);
    }
    function build() {
        const half = INSET * width.value;
        for (let i = 0; i < 12; i++) {
            const axis = Math.floor(i / 4), a = (axis + 1) % 3, b = (axis + 2) % 3;
            beam[a] = (i & 1) - half;
            beam[b] = (i >> 1 & 1) - half;
            beam[axis] = -half;
            beam[3 + a] = beam[3 + b] = 2 * half;
            beam[3 + axis] = 1 + 2 * half;
            lay(lines[i], beam);
        }
        sides.teleport(place[0], place[1], place[2]);
        sides.scale(place[3], place[4], place[5]);
    }
    return () => {
        const { target } = game.interaction, visible = !!target && game.world.border.contains(target.x, target.z);
        if (visible && follow(target) || painted !== revision) build();
        if (painted !== revision) {
            painted = revision;
            for (const line of lines) dye(line, rgba(color.value), opacity.value / 100);
            dye(sides, rgba(color.value), fill.value / 100);
        }
        for (let i = 0; i < 12; i++) lines[i].shown = visible;
        sides.shown = visible && fill.value > 0;
    };
});
