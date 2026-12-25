import BlockInteractionGeometry from "/js/mc/renderer/interaction/BlockInteractionGeometry";
import BlockInteractionRenderer from "/js/mc/renderer/interaction/BlockInteractionRenderer";
import { Mixin, rgba } from "webcraft";
import { feature } from "../core/feature";
import { playing } from "./playing";

const outline = feature("outline");
const percent = (value: number) => value + "%";
const color = outline.setting("color", { label: "Colour", default: "#ffc252", color: true });
const opacity = outline.setting("opacity", { label: "Opacity", default: 85, min: 0, max: 100, step: 5, format: percent });
const width = outline.setting("width", { label: "Width", default: 3, min: 1, max: 12, step: .5, format: value => value + "×" });
const fill = outline.setting("fill", { label: "Fill the sides", default: 0, min: 0, max: 60, step: 5, format: percent });

@Mixin
class OutlineShape extends BlockInteractionGeometry {
    static override outline() {
        const lines = super.outline();
        if (!outline.on) return lines;
        const sides = this.cube(), first = lines.positions.length, dyes = lines.colors.length;
        const positions = new Float32Array(first + sides.positions.length), uvs = new Float32Array(lines.uvs.length + sides.uvs.length);
        const colors = new Float32Array(dyes + sides.colors.length);
        positions.set(sides.positions, first);
        // Each corner lies a little beside 0 or 1. Only that little part grows.
        for (let i = 0; i < first; i++) {
            const edge = Math.round(lines.positions[i]);
            positions[i] = edge + (lines.positions[i] - edge) * width.value;
        }
        // The game names the corners of a side in a circle, but the renderers want the last two the other way round.
        // On its hair-thin lines nobody sees that half of each side is missing.
        for (let corner = 6; corner < positions.length; corner += 12) for (let i = corner; i < corner + 3; i++) {
            const third = positions[i];
            positions[i] = positions[i + 3];
            positions[i + 3] = third;
        }
        uvs.set(lines.uvs);
        uvs.set(sides.uvs, lines.uvs.length);
        const [red, green, blue] = rgba(color.value);
        for (let i = 0; i < colors.length; i += 4) colors.set([red, green, blue, (i < dyes ? opacity : fill).value / 100], i);
        return { ...lines, positions, uvs, colors };
    }
}

@Mixin
class OutlineMesh extends BlockInteractionRenderer {
    /** The next frame builds the frame again. */
    solar_renew() {
        if (!this._outline) return;
        if (this._outlineVisible) this._engine.removeFromScene(this._outline);
        this._outlineVisible = false;
        this._outline.dispose(this._engine);
        this._outline = undefined;
        this._engine.disposeTexture(this._whiteTexture);
        this._whiteTexture = undefined;
        this._matrix[0] = NaN;
    }
}
for (const setting of [outline.enabled, color, opacity, width, fill])
    setting.onChange(() => { (playing?.interactionRenderer as OutlineMesh | undefined)?.solar_renew(); });
