import HudMenuButton from "/js/mc/renderer/overlay/containers/modern/HudMenuButton";
import type HudDrawList from "/js/mc/renderer/hud/HudDrawList";
import type { HudPointerEvent } from "/js/mc/renderer/hud/HudNode";
import { playClick } from "/js/mc/guis/ui/MenuFeedback";
import type { HudNode, HudTools } from "webcraft";
import { type Color, theme } from "../core/theme";
import { Brush } from "./Brush";
import { Glide } from "./motion";
import type { Scroll } from "./Scroll";

export const faded = ([red, green, blue, alpha]: Color, share: number): Color => [red, green, blue, alpha * share];
export const between = (a: Color, b: Color, share: number): Color => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share, a[3] + (b[3] - a[3]) * share];

/** A switch that has turned this far, from 0 to 1. */
export function drawSwitch(brush: Brush, x: number, y: number, on: number) {
    const { colors, sizes: { switchWidth: width, switchHeight: height } } = theme;
    const radius = Math.min(2, theme.shape.controlRadius);
    const tab = Math.round(width * 2 / 3), start = brush.snap(x + on * (width - tab));
    const size = Math.min(6, height - 2, tab / 3);
    brush.round(x, y, width, height, radius, colors.field);
    brush.ring(x, y, width, height, radius, colors.edge);
    brush.round(start, y, tab, height, radius, between(colors.switchOff, colors.switchOn, on));
    brush.ring(start, y, tab, height, radius, faded(colors.text, .3));
    brush.text(on >= .5 ? "ON" : "OFF", start + tab / 2, y + (height - size) / 2, { role: "title", align: "center", size });
}
/** The place behind a text field or a row of choices. */
export function drawField(brush: Brush, width: number, height: number, active = false) {
    const { colors, shape } = theme;
    brush.round(0, 0, width, height, shape.controlRadius, colors.field);
    brush.ring(0, 0, width, height, shape.controlRadius, active ? colors.accent : colors.edge);
}
/** Behind a whole panel, with its shadow. */
export function drawPanel(brush: Brush, width: number, height: number) {
    const { colors, shape } = theme;
    brush.shadow(0, 0, width, height, shape.panelRadius);
    brush.round(0, 0, width, height, shape.panelRadius, colors.sheet);
    brush.ring(0, 0, width, height, shape.panelRadius, colors.edge);
}

/** Solar buttons retain the native input and accessibility behavior. */
export class SolarButton extends HudMenuButton {
    private readonly _hover: Glide;
    constructor(private readonly _brush: Brush, ui: HudTools, private readonly _label: string, onClick: () => void, x: number, y: number, width: number, height: number = theme.sizes.control) {
        super(ui.hud.white, () => {
            playClick(ui.game);
            typing.field?.end();
            onClick();
        }, { layout: { x, y, width, height } });
        // It tells others what the button says. The button paints the words itself.
        this.add(ui.text(_label, { visible: false }));
        this._hover = new Glide(ui.hud.scene, this, 0, () => this.invalidatePaint());
    }
    override _pointer(event: HudPointerEvent) {
        this._hover?.to(event.inside && event.type !== "cancel" ? 1 : 0, theme.motion.hover);
        super._pointer(event);
    }
    override paint(list: HudDrawList) {
        const { _brush: brush, enabled } = this, { width, height } = this.frame, { colors, shape, fonts } = theme, over = enabled ? this._hover.value : 0;
        brush.list = list;
        brush.round(0, 0, width, height, shape.controlRadius, enabled ? between(colors.button, colors.buttonOver, over) : colors.buttonOff);
        if (enabled) brush.ring(0, 0, width, height, shape.controlRadius, between(colors.edge, colors.accent, over));
        if (this._label === "Layout") {
            brush.round(0, 0, width, height, shape.controlRadius, faded(colors.accentDeep, .84 + over * .16));
            const spaced = "E D I T   H U D   L A Y O U T";
            const label = brush.measure(spaced, 6, "title") <= width - 6 ? spaced : width > 55 ? "EDIT HUD" : "HUD";
            brush.text(label, width / 2, (height - 6) / 2, { size: 6, role: "title", align: "center" });
            return;
        }
        if (this._label === "MODS") {
            brush.text("MODS", width / 2, (height - 11) / 2, { size: 11, align: "center" });
            return;
        }
        brush.text(brush.fit(this._label, width - 6), width / 2, (height - fonts.textSize) / 2, { align: "center", color: enabled ? colors.text : faded(colors.faint, 0.6) });
    }
}
export const action = (ui: HudTools, label: string, x: number, y: number, width: number, onClick: () => void) => new SolarButton(Brush.of(ui), ui, label, onClick, x, y, width);

/** The field that the player types in now. Pressing anything else ends it. */
export const typing: { field?: { readonly node: HudNode; end(enter?: boolean): void } } = {};

interface Uses {
    hover?(over: boolean, x: number, y: number): void;
    click?(x: number, y: number): void;
    /** From pressing to letting go, also outside of the widget. */
    drag?(x: number, y: number, start: boolean): void;
    /** What a finger moves when it slides over the widget. */
    scroll?: Scroll;
}
/** Lets the player use a widget with a mouse, a finger or a controller. */
export function usable<N extends HudNode>(ui: HudTools, node: N, { hover, click, drag, scroll }: Uses): N {
    let from: number | undefined, sliding = false, initial = 0;
    node.onPointer = event => {
        hover?.(event.inside && event.type !== "cancel", event.x, event.y);
        if (event.type === "down") {
            if (event.button) return;
            if (typing.field?.node !== node) typing.field?.end();
            if (node.disposed) return;
            from = event.y;
            sliding = false;
            initial = scroll?.at ?? 0;
            drag?.(event.x, event.y, true);
        } else if (from === undefined) return;
        else if (event.type === "move") {
            if (drag) drag(event.x, event.y, false);
            else if (scroll && event.pointerType === "touch" && (sliding ||= Math.abs(event.y - from) > 5)) scroll.to(node === scroll.node ? initial + from - event.y : scroll.at + from - event.y, false);
        } else {
            from = undefined;
            if (event.type === "up" && event.inside && !sliding && click) {
                playClick(ui.game);
                click(event.x, event.y);
            }
        }
    };
    return node;
}
/** A number from 0 to 1 that follows the pointer over a widget, and repaints it on the way. */
export function hovered(ui: HudTools, node: HudNode & { redraw(): void }) {
    const glide = new Glide(ui.hud.scene, node, 0, () => node.redraw());
    return { get value() { return glide.value; }, set: (over: boolean) => glide.to(over ? 1 : 0, theme.motion.hover) };
}
