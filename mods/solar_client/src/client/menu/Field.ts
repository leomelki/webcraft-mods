import HudTextInput from "/js/mc/renderer/hud/HudTextInput";
import type { HudDrawing, HudTools } from "webcraft";
import { type Color, theme } from "../core/theme";
import { Brush } from "./Brush";
import { drawField, faded, hovered, typing, usable } from "./look";
import type { Scroll } from "./Scroll";
import "./field.scss";

interface FieldOptions {
    /** Says what the field is for, to people who cannot see it. */
    label: string;
    value: string;
    hint?: string;
    /** Draw a magnifier before the text. */
    search?: boolean;
    maxLength?: number;
    scroll?: Scroll;
    onInput?(value: string): void;
    navigate?(step: number): void;
    /** The player is done. `enter` tells whether the Enter key said so. */
    onEnd?(value: string, enter: boolean): void;
}
const css = ([red, green, blue, alpha]: Color) => "rgba(" + [red, green, blue].map(part => Math.round(part * 255)).join() + "," + alpha + ")";

/**
 * A text field. The browser's own field lies over it only while the player types, because nothing clips that one
 * when the page behind it scrolls. Until then the text is painted like the rest of the menu.
 */
export class Field {
    readonly node: HudDrawing;
    readonly input: HudTextInput;
    constructor(ui: HudTools, width: number, private readonly _options: FieldOptions) {
        const { label, value, hint, search, maxLength = 256, scroll, onInput } = _options, brush = Brush.of(ui);
        const { colors, fonts, sizes: { control: height } } = theme, mark = height * 0.58, start = search ? mark + 9 : 6;
        this.node = brush.draw(width, height, () => {
            const active = typing.field === this, text = this.input.element.value;
            drawField(brush, width, height, active);
            if (!active && over.value) brush.ring(0, 0, width, height, theme.shape.controlRadius, faded(colors.accent, over.value * .55));
            if (search)
                brush.symbol("M16 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M14 14l8 8", 5, (height - mark) / 2, mark, colors.faint);
            if (!active) brush.text(brush.fit(text || hint || "", width - start - 5), start, (height - fonts.textSize) / 2, { color: text ? colors.text : colors.faint });
        });
        const over = hovered(ui, this.node);
        usable(ui, this.node, { scroll, hover: over.set, click: () => this.begin() });
        this.input = new HudTextInput(ui.hud.scene, this.node, ui.game.renderer.canvasElement, {
            label, maxLength, onInput,
            onSubmit: () => this.end(true),
            onBlur: () => this.end(),
            // The screen ends the field when the key comes up. Closing it here would let that key close the screen too.
            onKeyDown: event => {
                if (_options.navigate && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                    _options.navigate(event.key === "ArrowDown" ? 1 : -1);
                    return true;
                }
                return event.key === "Escape";
            }
        });
        const { element, surface } = this.input;
        element.value = value;
        element.placeholder = hint ?? "";
        surface.classList.add("solar-field");
        for (const [name, part] of Object.entries({
            text: css(colors.text), faint: css(colors.faint), accent: css(colors.accent), back: css(colors.sheet),
            font: brush.family() || "system-ui, sans-serif", weight: String(fonts.textWeight),
            size: fonts.textSize / height * 100 + "cqh", start: start / height * 100 + "cqh"
        })) surface.style.setProperty("--solar-" + name, part);
        this.node.own(() => { if (typing.field === this) typing.field = undefined; });
    }
    get value() { return this.input.element.value; }
    set value(value: string) {
        this.input.element.value = value;
        this.node.redraw();
    }
    begin() {
        if (typing.field === this) return;
        typing.field?.end();
        if (this.node.disposed) return;
        typing.field = this;
        this.input.show(this.value);
        this.node.redraw();
    }
    end(enter = false) {
        if (typing.field !== this) return;
        typing.field = undefined;
        this.input.hide();
        this.node.redraw();
        this._options.onEnd?.(this.value, enter);
    }
}
