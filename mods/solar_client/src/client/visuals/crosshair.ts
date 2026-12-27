import { type Draw, type HudDrawing, HudNode, HudTools, Mixin, mod, rgba } from "webcraft";
import { InGameHud } from "webcraft/game";
import { feature } from "../core/feature";
import { HUD_BACKGROUND } from "../core/theme";

export const crosshair = feature("crosshair");
export const shape = crosshair.setting("shape", {
    label: "Shape", default: "sunrise", choices: {
        sunrise: "Sunrise", cross: "Cross", ring: "Ring", corners: "Corners", arrow: "Arrow", dot: "Dot", drawn: "Your own"
    }
});
export const color = crosshair.setting("color", { label: "Colour", default: "#ffc252", color: true });
export const size = crosshair.setting("size", { label: "Size", default: 4, min: 1, max: 14, step: .5 });
export const gap = crosshair.setting("gap", { label: "Gap", default: 2, min: 0, max: 10, step: .5 });
export const thickness = crosshair.setting("thickness", { label: "Thickness", default: 1, min: .5, max: 4, step: .5 });
export const opacity = crosshair.setting("opacity", {
    label: "Opacity", default: 100, min: 10, max: 100, step: 5, format: value => value + "%"
});
export const dot = crosshair.setting("dot", { label: "Dot in the middle", default: false });
export const rim = crosshair.setting("rim", { label: "Dark rim", default: true });

/** The player's own picture: CELLS rows of CELLS places, "1" where it is filled. */
export const CELLS = 13;
const picture = mod.stored("crosshair", { cells: "" });
function checkedCells(value: unknown) {
    return typeof value === "string" && value.length === CELLS * CELLS && /^[01]+$/.test(value) ? value : "";
}
picture.value = { cells: checkedCells(picture.value?.cells) };
export const drawing = () => picture.value.cells;
export function restoreDrawing(value: unknown) {
    picture.value.cells = checkedCells(value);
    picture.save();
    redraw();
}
export const filled = (cell: number) => picture.value.cells[cell] === "1";
export function paintCell(cell: number, on: boolean) {
    const cells = [...picture.value.cells.padEnd(CELLS * CELLS, "0")];
    if ((cells[cell] === "1") === on) return;
    cells[cell] = on ? "1" : "0";
    picture.value.cells = cells.join("");
    picture.save();
    redraw();
}

export function clearPicture() { restoreDrawing(""); }

type Line = (fromX: number, fromY: number, toX: number, toY: number) => void;
/** Each shape is a set of lines around 0, 0. */
const shapes: Record<Exclude<typeof shape.value, "drawn">, (line: Line, near: number, far: number, half: number) => void> = {
    cross(line, near, far) {
        line(near, 0, far, 0);
        line(-near, 0, -far, 0);
        line(0, near, 0, far);
        line(0, -near, 0, -far);
    },
    // A horizon with three rays above it.
    sunrise(line, near, far) {
        line(-far, 0, -near, 0);
        line(near, 0, far, 0);
        line(0, -near, 0, -far);
        line(-near * .8, -near * .8, -far * .72, -far * .72);
        line(near * .8, -near * .8, far * .72, -far * .72);
    },
    ring(line, _near, far) {
        const parts = 24;
        for (let i = 0; i < parts; i++) {
            const from = i / parts * 2 * Math.PI, to = (i + 1.15) / parts * 2 * Math.PI;
            line(Math.cos(from) * far, Math.sin(from) * far, Math.cos(to) * far, Math.sin(to) * far);
        }
    },
    corners(line, near, far, half) {
        for (const x of [-1, 1]) for (const y of [-1, 1]) {
            line(x * (far + half), y * far, x * near, y * far);
            line(x * far, y * far, x * far, y * near);
        }
    },
    arrow(line, _near, far) {
        line(0, 0, -far * .75, far);
        line(0, 0, far * .75, far);
    },
    dot(line, _near, _far, half) { line(-half, 0, half, 0); }
};

/** Paint the crosshair around a point, larger than on the screen if asked. */
export function paint(draw: Draw, x: number, y: number, scale = 1) {
    const [red, green, blue] = rgba(color.value), alpha = opacity.value / 100, width = thickness.value;
    const layer = (extra: number, dye: Parameters<Draw["rect"]>[4]) => {
        const line: Line = (fromX, fromY, toX, toY) => {
            const length = Math.hypot(toX - fromX, toY - fromY) || 1, longX = (toX - fromX) / length * extra, longY = (toY - fromY) / length * extra;
            draw.line(x + (fromX - longX) * scale, y + (fromY - longY) * scale, x + (toX + longX) * scale, y + (toY + longY) * scale,
                dye, (width + extra * 2) * scale);
        };
        if (shape.value === "drawn") {
            const cell = width * scale, more = extra * scale, corner = CELLS / 2;
            for (let i = 0; i < CELLS * CELLS; i++) if (filled(i))
                draw.rect(x + (i % CELLS - corner) * cell - more, y + (Math.floor(i / CELLS) - corner) * cell - more, cell + more * 2, cell + more * 2, dye);
        } else shapes[shape.value](line, gap.value, gap.value + size.value, width / 2);
        if (dot.value) shapes.dot(line, 0, 0, width / 2);
    };
    if (rim.value) layer(.5, [HUD_BACKGROUND[0], HUD_BACKGROUND[1], HUD_BACKGROUND[2], alpha * .8]);
    layer(0, [red, green, blue, alpha]);
}

let mine: HudDrawing | undefined, own: HudNode | undefined;
/** Repaint after a change. It costs nothing in between. */
function redraw() {
    if (!mine) return;
    // Nobody has to aim without a crosshair because the drawing is still empty.
    const show = crosshair.on && (shape.value !== "drawn" || picture.value.cells.includes("1"));
    mine.visible = show;
    own.opacity = show ? 0 : 1;
    mine.redraw();
}
for (const setting of [crosshair.enabled, shape, color, size, gap, thickness, opacity, dot, rim]) setting.onChange(redraw);

@Mixin
class Crosshair extends InGameHud {
    override async createCrosshair(sprites: Parameters<InGameHud["createCrosshair"]>[0]) {
        own = await super.createCrosshair(sprites);
        // Both hang in one widget, so the game shows and hides them together.
        const both = new HudNode({ layout: { width: "100%", height: "100%" } });
        both.add(own);
        mine = both.add(new HudTools(this._game, this).draw(64, 64, draw => paint(draw, 32, 32),
            { layout: { anchorX: .5, anchorY: .5, pivotX: .5, pivotY: .5 } }));
        redraw();
        return both;
    }
}
