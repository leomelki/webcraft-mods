import type { HudDrawing, HudTools } from "webcraft";
import type { GameSession } from "webcraft/game";
import type { Feature } from "../core/feature";
import { HUD_BACKGROUND, ACCENT, HUD_TEXT } from "../core/theme";
import { appearance } from "../core/readout";
import { Widget } from "../core/widget";
import { elapsed, title } from "./format";

const levels = ["", "", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"];
type Add = (id: string, seconds: number, level: number) => void;

export function effectTimers(feature: Feature, collect: (game: GameSession, add: Add) => void) {
    const icons = feature.setting("icons", { label: "Show Icons", default: true });
    const compact = feature.setting("compact", { label: "Compact", default: false });
    const roman = feature.setting("roman", { label: "Roman Numerals", default: true });
    const low = feature.setting("warning", { label: "Low Time Color", default: true });
    const style = appearance(feature);
    const rows: { id: string; sprite: string; label: string; level: number; seconds: number; time: string }[] = [];
    let count = 0, dirty = false, width = 0, height = 0, rowHeight = 0, start = 0;
    const refresh = () => { dirty = true; };
    for (const setting of [icons, compact, low]) setting.onChange(refresh);
    roman.onChange(() => { rows.length = 0; refresh(); });
    style.watch(refresh);
    const add: Add = (id, seconds, level) => {
        const row = rows[count++];
        if (!row || row.id !== id || row.level !== level) {
            const suffix = level === 1 ? "" : roman.value && levels[level] ? levels[level] : " " + level;
            rows[count - 1] = {
                id, level, seconds, sprite: id.replace(":", ":mob_effect/"), label: title(id) + suffix,
                time: seconds < 0 ? "∞" : elapsed(seconds)
            };
            dirty = true;
        } else if (row.seconds !== seconds) {
            row.seconds = seconds;
            row.time = seconds < 0 ? "∞" : elapsed(seconds);
            dirty = true;
        }
    };
    new Widget(feature, { ax: 0, ay: 0, x: 0, y: 9, scale: 1 }, ui => {
        dirty = true;
        count = 0;
        return ui.draw(0, 0, draw => {
            if (!count) return;
            style.paint(draw, width, height);
            const paint = { size: 8, color: style.color, shadow: style.shadow };
            for (let i = 0; i < count; i++) {
                const row = rows[i], y = i * rowHeight, size = compact.value ? 10 : 18;
                if (icons.value) draw.sprite(row.sprite, 1, y + 1, size, size);
                const x = draw.text(row.label, start, y + 2, paint);
                const warn = low.value && row.seconds >= 0 && row.seconds <= 10;
                draw.text(row.time, compact.value ? start + x + 5 : start, y + (compact.value ? 2 : 12),
                    { ...paint, color: warn ? [1, .3, .3, 1] : style.color });
            }
        });
    }, { tick(node, game) {
        count = 0;
        collect(game, add);
        if (!dirty && count === rows.length) return;
        rows.length = count;
        dirty = false;
        start = icons.value ? (compact.value ? 14 : 22) : 2;
        rowHeight = compact.value ? 13 : 22;
        width = 0;
        height = count * rowHeight;
        for (const row of rows) {
            const font = game.renderer.overlay.hud.font;
            const label = font.prepare(row.label, 8).width, time = font.prepare(row.time, 8).width;
            width = Math.max(width, start + (compact.value ? label + time + 5 : Math.max(label, time)) + 2);
        }
        node.setLayout({ width, height });
        (node as HudDrawing).redraw();
    } });
}

// Precompute the progress arc once. During a cooldown only the sweep and label change.
const segments = 48;
const arc = Array.from({ length: segments + 1 }, (_, i) => {
    const angle = 2 * Math.PI * i / segments;
    return { x: 20 + 17 * Math.sin(angle), y: 20 - 17 * Math.cos(angle) };
});
type AddItem = (name: string, remaining: number, duration: number) => void;
export function cooldownTimers(feature: Feature, collect: (game: GameSession, add: AddItem) => void) {
    const mode = feature.setting("mode", { label: "Display Mode", default: "ring", choices: { ring: "Circle", text: "Text" } });
    const rows: { id: string; label: string; time: string; ticks: number; sweep: number; icon: ReturnType<HudTools["item"]> }[] = [];
    let count = 0, dirty = false, width = 0, height = 0, tools: HudTools, paint: HudDrawing;
    mode.onChange(() => { dirty = true; });
    const add: AddItem = (id, remaining, duration) => {
        let row = rows[count];
        if (!row) {
            row = { id, label: title(id), time: "", ticks: -1, sweep: 0,
                icon: widget.entry.node.add(tools.item(id, { layout: { x: 8, y: count * 42 + 8, scale: 1.5 } })) };
            rows.push(row);
        }
        if (row.id !== id) {
            row.icon.set(id);
            row.id = id;
            row.label = title(id);
            row.ticks = -1;
        }
        count++;
        if (row.ticks === remaining) return;
        row.ticks = remaining;
        row.time = (remaining / 20).toFixed(1) + "s";
        row.sweep = Math.ceil(segments * remaining / duration);
        dirty = true;
    };
    const widget = new Widget(feature, { ax: 1, ay: 0, x: 0, y: 10, scale: 1 }, ui => {
        rows.length = count = 0;
        tools = ui;
        dirty = true;
        paint = ui.draw(0, 0, draw => {
            if (!count) return;
            const circle = mode.value === "ring";
            draw.rect(0, 0, width, height, HUD_BACKGROUND);
            for (let i = 0; i < count; i++) {
                const y = i * (circle ? 42 : 13), row = rows[i];
                if (circle) {
                    for (let n = 0; n < segments; n++) {
                        const a = arc[n], b = arc[n + 1];
                        draw.line(a.x, y + a.y, b.x, y + b.y, n < row.sweep ? HUD_TEXT : HUD_BACKGROUND, 3);
                    }
                } else draw.text(row.label, 4, y + 3, { size: 8, color: ACCENT });
                draw.text(row.time, width - 4, y + (circle ? 16 : 3), { size: 8, color: HUD_TEXT, align: "right" });
            }
        });
        return ui.group([paint], { layout: { width: 0, height: 0 } });
    }, { tick(node, game) {
        const previous = count;
        count = 0;
        collect(game, add);
        if (!dirty && count === previous) return;
        dirty = false;
        const circle = mode.value === "ring", font = tools.hud.font;
        for (let i = 0; i < rows.length; i++) rows[i].icon.visible = circle && i < count;
        width = 0;
        height = count * (circle ? 42 : 13);
        for (let i = 0; i < count; i++) {
            const row = rows[i], offset = circle ? 46 : font.prepare(row.label, 8).width + 16;
            width = Math.max(width, offset + font.prepare(row.time, 8).width);
        }
        if (node.layout.width !== width || node.layout.height !== height) {
            node.setLayout({ width, height });
            paint.setLayout({ width, height });
        }
        paint.redraw();
    } });
}
