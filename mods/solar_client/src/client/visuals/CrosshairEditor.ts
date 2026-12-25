import { type HudDrawing, type HudNode, type HudTools, rgba, mod } from "webcraft";
import { theme } from "../core/theme";
import { SolarScreen } from "../menu/SolarScreen";
import { drawPanel, SolarButton, usable } from "../menu/look";
import { symbol } from "../menu/symbols";
import { type Color } from "../core/theme";
import * as cross from "./crosshair";
import { playing } from "./playing";

const WIDTH = 276, HEIGHT = 178, CELL = 10, BOARD = 130;
const COLORS = ["#ffc252", "#ff7a33", "#ffffff", "#7dff6a", "#4fd8ff", "#ff5fa2", "#1b1722"];
/** What the crosshair is seen against: sky, grass, stone and a cave. */
const BEHIND: readonly Color[] = [[.52, .7, 1, 1], [.36, .55, .25, 1], [.5, .5, .5, 1], [.05, .05, .07, 1]];

/** Shows the crosshair large while it changes. The board takes clicks when the player draws it. */
export class CrosshairEditor extends SolarScreen {
    protected readonly shade = theme.colors.dim;
    protected wheel() {}
    board: HudDrawing;
    private _stops: (() => void)[] = [];
    protected draw(ui: HudTools, root: HudNode) {
        this._forget();
        const { brush } = this, { colors } = theme;
        const scale = Math.min(1, (ui.hud.scene.width - 8) / WIDTH, (ui.hud.scene.height - 8) / HEIGHT);
        const card = root.add(ui.group([brush.draw(WIDTH, HEIGHT, () => {
            drawPanel(brush, WIDTH, HEIGHT);
            symbol(brush, "crosshair", 9, 5, 12);
            brush.text("C R O S S H A I R", 26, 7, { role: "title" });
            brush.rect(4, 20, WIDTH - 8, .5, colors.edge);
        })], { layout: { width: WIDTH, height: HEIGHT, scale, anchorX: .5, anchorY: .5, pivotX: .5, pivotY: .5 } }));
        const board = this.board = card.add(this._board(ui));
        const rows = card.add(ui.group([], { layout: { x: 150, y: 22 } }));
        let y = 0;
        const row = (label: string, change: (by: number) => void, value: () => string) => {
            const shown = rows.add(brush.draw(114, 13, () => {
                brush.text(label, 0, 3, { size: 7, color: colors.faint });
                brush.text(value(), 81, 3, { align: "center", size: 7 });
                brush.chevron(52, 6, false, colors.accentDeep);
                brush.chevron(107, 6, true, colors.accentDeep);
            }, 0, y));
            usable(ui, shown, { click: x => change(x < 81 ? -1 : 1) });
            y += 14;
            return () => shown.redraw();
        };
        const choices = Object.keys((cross.shape.options as { choices: object }).choices) as (typeof cross.shape.value)[];
        const names = (cross.shape.options as { choices: Record<string, string> }).choices;
        const updates = [row("Shape", by => {
            cross.shape.set(choices[(choices.indexOf(cross.shape.value) + by + choices.length) % choices.length]);
        }, () => names[cross.shape.value])];
        for (const setting of [cross.size, cross.gap, cross.thickness, cross.opacity]) {
            const { label, min, max, step, format } = setting.options as { label: string; min: number; max: number; step: number; format?(value: number): string };
            updates.push(row(label, by => setting.set(Math.max(min, Math.min(max, setting.value + by * step))),
                () => format?.(setting.value) ?? String(setting.value)));
        }
        for (const setting of [cross.dot, cross.rim])
            updates.push(row((setting.options as { label: string }).label.replace(" in the middle", ""), () => setting.set(!setting.value), () => setting.value ? "On" : "Off"));
        const swatches = COLORS.map((color, i) => {
            const swatch = ui.draw(12, 12, draw => {
                draw.rect(1, 1, 10, 10, cross.color.value === color ? theme.colors.text : [0, 0, 0, .5]);
                draw.rect(2, 2, 8, 8, rgba(color));
            });
            swatch.setLayout({ x: i * 16, y: y + 3 });
            rows.add(usable(ui, swatch, { click: () => cross.color.set(color) }));
            return swatch;
        });
        const empty = card.add(new SolarButton(brush, ui, "Clear", () => {
            cross.clearPicture();
            board.redraw();
        }, 10, 158, 50, 14));
        card.add(new SolarButton(brush, ui, "Done", () => this.close(), WIDTH - 60, 158, 50, 14));
        const refresh = () => {
            for (const update of updates) update();
            for (const swatch of swatches) swatch.redraw();
            empty.visible = cross.shape.value === "drawn";
            board.redraw();
        };
        refresh();
        this._stops = cross.crosshair.settings.map(setting => setting.onChange(refresh));
    }
    override onQuit() {
        this._forget();
        return super.onQuit();
    }
    private _forget() {
        for (const stop of this._stops) stop();
        this._stops = [];
    }
    private _board(ui: HudTools): HudDrawing {
        let pen: boolean | undefined;
        const board = ui.draw(BOARD, BOARD, draw => {
            const half = BOARD / 2;
            BEHIND.forEach((color, i) => draw.rect(i % 2 * half, Math.floor(i / 2) * half, half, half, color));
            if (cross.shape.value !== "drawn") return cross.paint(draw, half, half, 4);
            for (let cell = 0; cell < cross.CELLS ** 2; cell++) {
                const x = cell % cross.CELLS * CELL, y = Math.floor(cell / cross.CELLS) * CELL;
                if (cross.filled(cell)) draw.rect(x, y, CELL, CELL, rgba(cross.color.value));
                draw.rect(x + CELL - 1, y, 1, CELL, [0, 0, 0, .2]);
                draw.rect(x, y + CELL - 1, CELL, 1, [0, 0, 0, .2]);
            }
        }, { layout: { x: 10, y: 22 } });
        // Pressing on an empty place draws, on a filled one it wipes, until the button is let go.
        board.onPointer = ({ type, x, y }) => {
            if (cross.shape.value !== "drawn" || type === "up" || type === "cancel") { pen = undefined; return; }
            const column = Math.floor(x / CELL), line = Math.floor(y / CELL);
            if (column < 0 || line < 0 || column >= cross.CELLS || line >= cross.CELLS) return;
            const cell = line * cross.CELLS + column;
            if (type === "down") pen = !cross.filled(cell);
            if (pen === undefined) return;
            cross.paintCell(cell, pen);
            board.redraw();
        };
        return board;
    }
}

export function openEditor() {
    if (playing) playing.currentMenu = new CrosshairEditor(playing, playing.currentMenu);
}
cross.crosshair.action("Open the editor", openEditor);
mod.command("crosshair", { description: "Draw your own crosshair", run: openEditor });
