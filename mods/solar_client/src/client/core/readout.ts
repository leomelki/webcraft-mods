import { rgba, type Draw, type HudDrawing, type HudTools, type Setting } from "webcraft";
import type { GameSession } from "webcraft/game";
import type { Feature } from "./feature";
import type { Place } from "./layout";
import { HUD_BACKGROUND, HUD_TEXT } from "./theme";
import { Widget } from "./widget";

const HEIGHT = 12, PADDING = 3;

const cornerSettings: Setting<boolean>[] = [];

export function applyRoundedCorners(value: boolean) {
    for (const setting of cornerSettings) setting.set(value);
}

/** Shared HUD colours apply until a player chooses a custom one. */
export function appearance(feature: Feature) {
    const shadow = feature.setting("shadow", { label: "Text Shadow", default: true });
    const text = feature.setting("text_color", { label: "Text Color", default: "#ffffff", color: true });
    const plate = feature.setting("plate", { label: "Background", default: false });
    const visible = () => plate.value;
    const background = feature.setting("background", { label: "Background Color", default: "#000000", color: true, showIf: visible });
    const opacity = feature.setting("opacity", { label: "Background Opacity", default: 38, min: 0, max: 100, format: n => n + "%", showIf: visible });
    const rounded = feature.setting("rounded", { label: "Rounded Corners", default: false, showIf: visible });
    cornerSettings.push(rounded);
    let color = HUD_TEXT, fill = HUD_BACKGROUND;
    function refresh() {
        color = text.changed ? rgba(text.value) : HUD_TEXT;
        fill = background.changed || opacity.changed ? rgba(background.value, opacity.value / 100) : HUD_BACKGROUND;
    }
    refresh();
    return {
        get color() { return color; },
        get shadow() { return shadow.value; },
        watch(redraw: () => void) {
            for (const option of [shadow, text, plate, background, opacity, rounded]) option.onChange(() => { refresh(); redraw(); });
        },
        paint(draw: Draw, width: number, height: number) {
            if (!plate.value || !width || !height) return;
            if (!rounded.value || width < 6 || height < 6) return draw.rect(0, 0, width, height, fill);
            draw.rect(2, 0, width - 4, 1, fill);
            draw.rect(1, 1, width - 2, 1, fill);
            draw.rect(0, 2, width, height - 4, fill);
            draw.rect(1, height - 2, width - 2, 1, fill);
            draw.rect(2, height - 1, width - 4, 1, fill);
        }
    };
}

/** A line of text on a small plate. Changing a setting invalidates even a stationary value. */
export function readout(feature: Feature, home: Omit<Place, "scale">, read: (game: GameSession) => string) {
    const brackets = feature.setting("brackets", { label: "Brackets", default: false });
    const tint = feature.setting("bracket_color", { label: "Bracket Color", default: "#ffffff", color: true, showIf: () => brackets.value });
    const style = appearance(feature);
    let text = "", tools: HudTools, dirty = true, width = 0, start = 0;
    const widget = new Widget(feature, { ...home, scale: 1 }, ui => {
        tools = ui;
        dirty = true;
        return ui.draw(0, HEIGHT, draw => {
            if (!text) return;
            style.paint(draw, width, HEIGHT);
            if (brackets.value) {
                const paint = { size: 8, color: rgba(tint.value), shadow: style.shadow };
                draw.text("[", PADDING, 2, paint);
                draw.text("]", width - PADDING, 2, { ...paint, align: "right" });
            }
            draw.text(text, start, 2, { size: 8, color: style.color, shadow: style.shadow });
        });
    }, {
        tick(node, game) {
            const next = read(game);
            if (!dirty && next === text) return;
            dirty = false;
            text = next;
            const font = tools.hud.font;
            start = PADDING + (brackets.value ? font.prepare("[", 8).width : 0);
            const size = text ? start + font.prepare(text, 8).width + (brackets.value ? font.prepare("]", 8).width : 0) + PADDING : 0;
            if (size !== width || node.layout.width !== size) {
                width = size;
                node.setLayout({ width });
            }
            (node as HudDrawing).redraw();
        }
    });
    const redraw = () => { dirty = true; };
    style.watch(redraw);
    brackets.onChange(redraw);
    tint.onChange(redraw);
    return widget;
}
