// Narrow pages stack the controls below their labels.
import type { KeyBind } from "/js/mc/mods/Keys";
import { keys } from "/js/mc/mods/Registry";
import type { ChoiceOptions, ColorOptions, ListOptions, NumberOptions, TextOptions } from "/js/mc/mods/Settings";
import { type HudNode, type HudTools, rgba, type Setting } from "webcraft";
import { theme } from "../core/theme";
import type { Color } from "../core/theme";
import type { Brush } from "./Brush";
import { fromHsv, toHsv } from "./color";
import { Field } from "./Field";
import { drawField, drawSwitch, faded, hovered, typing, usable } from "./look";
import { Glide } from "./motion";
import type { Scroll } from "./Scroll";

/** What controls need from the page they are on. */
export interface Page {
    readonly ui: HudTools;
    readonly brush: Brush;
    readonly width: number;
    readonly scroll: Scroll;
    /** Runs after every change of a setting. */
    follow(update: () => void): void;
    /** Give the player's next key to `take`. It gets nothing when the player gives up. */
    nextKey(take: (code?: string) => void): void;
}

/** Help below a label, in the smaller size. */
const help = ({ brush, width }: Page, text: string) => brush.words(text, {
    x: 6, size: theme.fonts.smallSize, color: theme.colors.faint,
    wrap: true, width: width - 12
});

const inline = (page: Page) => page.width >= 180;
const inset = 6, resetWidth = 16;
type Resettable = Pick<Setting<unknown>, "changed" | "reset">;

/** Leave the same right gutter on each row so that controls stay still as resets appear. */
function resetButton(page: Page, row: HudNode, height: number, setting: Resettable) {
    const { ui, brush, width, scroll } = page;
    const button = row.add(brush.draw(resetWidth, height, () => {
        brush.symbol("M20 5v6h-6M20 11a8 8 0 1 0-2 7", resetWidth / 2 - 4, height / 2 - 4, 8,
            over.value ? theme.colors.text : theme.colors.faint);
    }, width - resetWidth));
    const over = hovered(ui, button);
    usable(ui, button, { scroll, hover: over.set, click: () => setting.reset() });
    const refresh = () => { button.visible = setting.changed; };
    refresh();
    page.follow(refresh);
    return refresh;
}

function inlineRow(page: Page, label: string, description: string | undefined, control: HudNode, setting: Resettable, before?: HudNode) {
    const { ui, brush, width } = page, { fonts, colors } = theme;
    const x = width - resetWidth - Number(control.layout.width);
    const valueX = before ? x - Number(before.layout.width) - 6 : x;
    const room = valueX - inset * 2;
    const name = brush.words(label, { width: room, wrap: true, color: colors.faint, size: fonts.textSize + 1 });
    const words = name.prepareText(room).height, height = Math.max(words, Number(control.layout.height));
    name.setLayout({ x: inset, y: brush.snap((height - words) / 2) });
    control.setLayout({ x, y: brush.snap((height - Number(control.layout.height)) / 2) });
    const made = ui.group([name, control], { layout: { width, height } });
    if (before) made.add(before).setLayout({ x: valueX, y: brush.snap((height - Number(before.layout.height)) / 2) });
    const refresh = resetButton(page, made, height, setting);
    if (description) {
        const detail = made.add(help(page, description));
        detail.setLayout({ y: height + 2 });
        made.setLayout({ height: height + 3 + detail.prepareText(width - 12).height });
    }
    return { made, refresh };
}

/** A label with something at its right end, and the help below it. */
function block(page: Page, label: string, description?: string, right?: HudNode, rightWidth = 0, reset?: Resettable) {
    const { ui, brush, width } = page, compact = inline(page);
    const end = compact && reset ? width - resetWidth : width, from = compact ? inset : 0;
    const room = Math.max(1, end - from - (right ? rightWidth + 8 : 0));
    const name = brush.words(label, { x: from, wrap: true, width: room,
        size: theme.fonts.textSize + Number(compact), color: compact ? theme.colors.faint : theme.colors.text });
    const words = name.prepareText(room).height;
    const height = Math.max(words, right ? Number(right.layout.height) : 0);
    name.setLayout({ y: brush.snap((height - words) / 2) });
    const head = ui.group([name], { layout: { width, height } });
    if (right) {
        head.add(right);
        right.setLayout({ x: end - rightWidth, y: brush.snap((height - Number(right.layout.height)) / 2) });
    }
    if (compact && reset) resetButton(page, head, height, reset);
    const made = ui.column([head], { layout: { width, gap: 4 } });
    if (description) made.add(help(page, description));
    return { made, head };
}

/** Scroll until the whole block can be seen, such as after it has grown. */
function reveal({ ui, scroll }: Page, made: HudNode) {
    // Asking for a place makes the scene work out all of them.
    ui.hud.scene.bounds(scroll.node);
    scroll.show(made.frame.y, made.frame.y + made.frame.height);
}

function toggle(page: Page, setting: Setting<boolean>) {
    const { ui, brush, scroll } = page, { label, description } = setting.options, { switchWidth: width, switchHeight: height } = theme.sizes;
    const mark = brush.draw(width, height, () => drawSwitch(brush, 0, 0, turn.value));
    const turn = new Glide(ui.hud.scene, mark, Number(setting.value), () => mark.redraw());
    page.follow(() => turn.to(Number(setting.value), theme.motion.switch));
    if (inline(page)) {
        const start = inset + width + 6, room = page.width - start - resetWidth;
        const name = brush.words(label, { width: room, wrap: true, color: theme.colors.faint, size: theme.fonts.textSize + 1 });
        const words = name.prepareText(room).height, h = Math.max(height + 1, words);
        mark.setLayout({ x: inset, y: brush.snap((h - height) / 2) });
        name.setLayout({ x: start, y: brush.snap((h - words) / 2) });
        const head = ui.group([mark, name], { layout: { width: page.width, height: h } });
        resetButton(page, head, h, setting);
        usable(ui, head, { scroll, click: () => setting.set(!setting.value) });
        const made = ui.column([head], { layout: { width: page.width, gap: 2 } });
        if (description) made.add(help(page, description));
        return made;
    }
    const { made, head } = block(page, label, description, mark, width);
    usable(ui, head, { scroll, click: () => setting.set(!setting.value) });
    return made;
}

const plain = (value: number) => String(+value.toFixed(3));
export function slider(
    page: Page,
    setting: Pick<Setting<number>, "value" | "changed" | "reset" | "set">,
    { label, description, min, max, step = 1, format = plain }: NumberOptions
) {
    const { ui, brush } = page, { colors, fonts } = theme, compact = inline(page);
    const width = compact ? Math.round(page.width * .58) : page.width;
    const size = compact ? 6 : fonts.textSize;
    const room = Math.min(page.width * .2, Math.max(...[min, max, setting.value].map(value => brush.measure(format(value), size))) + 4);
    const value = brush.draw(room, size, () => {
        brush.text(brush.fit(format(setting.value), room, size), room, 0, { align: "right", size, color: compact ? colors.faint : colors.accent });
    });
    const height = 12, knob = compact ? 9 : 8;
    const track = brush.draw(width, height, () => {
        const at = brush.snap((width - knob) * (setting.value - min) / (max - min || 1)), middle = height / 2;
        brush.round(0, middle - 1.5, width, 3, 1.5, compact ? colors.field : colors.raised);
        if (compact) brush.round(0, middle - 1.5, at + knob / 2, 3, 1.5, faded(colors.accentDeep, .55));
        else if (at > 1) brush.dawn(1, middle - 1.5, at + knob / 2 - 1, 3);
        if (over.value) brush.round(at - 3, middle - knob / 2 - 3, knob + 6, knob + 6, knob, faded(colors.accent, 0.22 * over.value));
        brush.round(at, middle - knob / 2, knob, knob, knob / 2, compact ? colors.accentDeep : colors.knobOn);
        if (compact) brush.ring(at, middle - knob / 2, knob, knob, knob / 2, faded(colors.accent, .5), .5);
    });
    const over = hovered(ui, track);
    usable(ui, track, {
        hover: over.set,
        drag(x) {
            const wanted = Math.max(0, Math.min(1, (x - knob / 2) / (width - knob))) * (max - min) / step;
            setting.set(Math.min(max, +(min + Math.round(wanted) * step).toFixed(6)));
        }
    });
    page.follow(() => { value.redraw(); track.redraw(); });
    if (compact) return inlineRow(page, label, description, track, setting, value).made;
    const { made } = block(page, label, description, value, room);
    made.add(track);
    return made;
}

function choice(page: Page, setting: Setting<string>, { label, description, choices }: ChoiceOptions<string>) {
    const { ui, brush, scroll } = page, { colors, shape, fonts } = theme, compact = inline(page);
    const names = Object.keys(choices), size = compact ? fonts.smallSize : fonts.textSize;
    const required = Math.max(...names.map(name => brush.measure(choices[name], size))) + 8;
    const width = compact ? Math.round(Math.min(page.width * .55, Math.max(100, required + 24))) : page.width;
    const height = compact ? Math.max(12, size + 4) : theme.sizes.control;
    const each = width / names.length, line = (height - size) / 2;
    const beside = required <= each;
    let over = -1;
    /** Side by side each choice has its own place. Otherwise the left half goes back, and the right half on. */
    const part = (x: number) => Math.max(0, Math.min(names.length - 1, Math.floor(x / (beside ? each : width / 2))));
    const row = brush.draw(width, height, () => {
        if (!compact || beside) drawField(brush, width, height);
        const at = names.indexOf(setting.value);
        if (beside) {
            if (at >= 0) {
                const x = 1.5 + (each * names.length - 3 - (each - 3)) * place.value / Math.max(1, names.length - 1);
                brush.round(x, 1.5, each - 3, height - 3, Math.max(0, shape.controlRadius - 1.5), colors.chosen);
                brush.ring(x, 1.5, each - 3, height - 3, Math.max(0, shape.controlRadius - 1.5), colors.accent);
            }
            names.forEach((name, i) => brush.text(choices[name], (i + 0.5) * each, line, { align: "center", size, color: i === at ? colors.accent : i === over ? colors.text : colors.faint }));
        } else {
            const arrow = compact ? colors.accentDeep : colors.faint;
            brush.chevron(6, height / 2, false, over === 0 ? colors.accent : arrow);
            brush.chevron(width - 9, height / 2, true, over === 1 ? colors.accent : arrow);
            brush.text(brush.fit(choices[setting.value], width - 28, size), width / 2, line, { align: "center", size, color: compact ? colors.faint : colors.accent });
        }
    });
    const place = new Glide(ui.hud.scene, row, names.indexOf(setting.value), () => row.redraw());
    usable(ui, row, {
        scroll,
        hover(now, x) {
            const next = now ? part(x) : -1;
            if (next !== over) { over = next; row.redraw(); }
        },
        click(x) {
            const at = part(x), next = beside ? at : names.indexOf(setting.value) + (at ? 1 : -1);
            setting.set(names[(next + names.length) % names.length]);
        }
    });
    page.follow(() => { place.to(names.indexOf(setting.value), theme.motion.switch); row.redraw(); });
    if (compact) return inlineRow(page, label, description, row, setting).made;
    const { made } = block(page, label, description);
    made.add(row);
    return made;
}

const PARTS = 32;
const presets = [
    "#ba101a", "#ff6060", "#ffffff",
    "#ffaf00", "#fafa55", "#c8c8c8",
    "#00af00", "#55ff55", "#979797",
    "#55ffff", "#00aaaa", "#656565",
    "#0000bb", "#5555ff", "#333333",
    "#ff55ff", "#aa00aa", "#000000"
];
const spectrumColors = Array.from({ length: 60 }, (_, i) => rgba(fromHsv(i / 59, 1, 1)));
const clamp = (n: number) => Math.min(1, Math.max(0, n));

function color(page: Page, setting: Setting<string>, { label, description }: ColorOptions) {
    const { ui, brush, width, scroll } = page, { colors, fonts } = theme, compact = inline(page);
    const sample = compact ? 11 : 18, right = brush.measure("#MMMMMM", fonts.smallSize) + sample + 6;
    // A grey has no hue. Remember what the player chose, or the first slider would jump back to red.
    let [hue, strength, light] = toHsv(setting.value), mine = setting.value;
    const swatch = brush.draw(right, 11, () => {
        const x = compact ? 0 : right - sample;
        brush.text(setting.value.toUpperCase(), compact ? sample + 5 : x - 5, (11 - fonts.smallSize) / 2,
            { size: fonts.smallSize, align: compact ? "left" : "right", color: colors.faint });
        brush.round(x, 0, sample, 11, theme.shape.controlRadius * 0.7, rgba(setting.value));
        brush.ring(x, 0, sample, 11, theme.shape.controlRadius * 0.7, faded(colors.text, 0.7), Math.max(0.5, theme.shape.border));
    });
    const { made, head } = block(page, label, description, swatch, right, setting);
    const picker = made.add(compact ? brush.group([], 0, 0, width, 64) : ui.column([], { layout: { width, gap: 4 } }));
    picker.visible = false;
    const bars: (() => void)[] = [];
    const commit = () => {
        mine = fromHsv(hue, strength, light);
        setting.set(mine);
        // Even when the chosen color is gray, the hue cursor should follow the pointer.
        for (const paintAgain of bars) paintAgain();
    };
    const bar = (at: () => number, paint: (share: number) => Color, take: (share: number) => void) => {
        const strip = picker.add(brush.draw(width, 11, () => {
            // The ends are round, and the parts between them make the fade.
            brush.round(0, 1.5, 10, 8, 4, paint(0));
            brush.round(width - 10, 1.5, 10, 8, 4, paint(1));
            for (let i = 0; i < PARTS; i++) brush.rect(4 + (width - 8) * i / PARTS, 1.5, (width - 8) / PARTS, 8, paint((i + 0.5) / PARTS));
            const x = brush.snap((width - 6) * at());
            brush.round(x - 1, 0, 8, 11, 3, colors.sheet);
            brush.round(x, 1, 6, 9, 2.5, colors.knobOn);
        }));
        usable(ui, strip, {
            drag(x) {
                take(Math.max(0, Math.min(1, (x - 3) / (width - 6))));
                commit();
            }
        });
        bars.push(() => strip.redraw());
    };
    const codeWidth = compact ? 60 : width;
    let codeX = 0;
    if (compact) {
        const w = Math.min(114, width - codeWidth - 64), h = spectrumColors.length;
        const x = Math.floor((width - w - codeWidth - 58) / 2), y = 2;
        codeX = x + w + 58;
        const field = picker.add(brush.draw(w, h, () => {
            brush.saturationValue(0, 0, w, h, rgba(fromHsv(hue, 1, 1)));
            brush.ring(0, 0, w, h, 1, colors.text);
            const cx = brush.snap(strength * w), cy = brush.snap((1 - light) * h);
            brush.round(cx - 2.5, cy - 2.5, 5, 5, 2.5, [0, 0, 0, 1]);
            brush.round(cx - 1.5, cy - 1.5, 3, 3, 1.5, [1, 1, 1, 1]);
        }, x, y));
        usable(ui, field, { drag(px, py) {
            strength = clamp(px / w);
            light = 1 - clamp(py / h);
            commit();
        } });
        const spectrum = picker.add(brush.draw(10, h, () => {
            for (let i = 0; i < h; i++) brush.rect(0, i, 10, 1, spectrumColors[i]);
            brush.ring(0, 0, 10, h, 1, colors.text);
            const cy = brush.snap(hue * h);
            brush.rect(-1, cy - 1.5, 12, 3, [0, 0, 0, 1]);
            brush.rect(-1, cy - .5, 12, 1, [1, 1, 1, 1]);
        }, x + w + 6, y));
        usable(ui, spectrum, { drag(_px, py) { hue = clamp(py / h); commit(); } });
        const palette = picker.add(brush.draw(30, h, () => {
            presets.forEach((value, i) => {
                const left = (i % 3) * 10 + 1, top = Math.floor(i / 3) * 10 + 1;
                brush.round(left, top, 8, 8, 2, rgba(value));
                brush.ring(left, top, 8, 8, 2, faded(colors.text, .65), .5);
                if (setting.value.toLowerCase() === value) brush.ring(left - 1, top - 1, 10, 10, 2, colors.accent);
            });
        }, x + w + 22, y));
        usable(ui, palette, { scroll, click(px, py) {
            const next = presets[Math.floor(py / 10) * 3 + Math.floor(px / 10)];
            if (next) setting.set(next);
        } });
        bars.push(() => field.redraw(), () => spectrum.redraw(), () => palette.redraw());
    } else {
        bar(() => hue, share => rgba(fromHsv(share, 1, 1)), share => { hue = share; });
        bar(() => strength, share => rgba(fromHsv(hue, share, light)), share => { strength = share; });
        bar(() => light, share => rgba(fromHsv(hue, strength, share)), share => { light = share; });
    }
    const code = new Field(ui, codeWidth, {
        label: label + " as a number", value: setting.value, maxLength: 7, scroll,
        onInput: text => {
            if (/^#?[0-9a-f]{6}$/i.test(text)) setting.set("#" + text.replace("#", "").toLowerCase());
        },
        onEnd: () => { code.value = setting.value; }
    });
    if (compact) {
        picker.add(brush.draw(codeWidth, 10, () => {
            brush.text("HEX", 0, 2, { size: 6, role: "title", color: colors.faint });
        }, codeX, 12));
        code.node.setLayout({ x: codeX, y: 23 });
    }
    picker.add(code.node);
    usable(ui, head, {
        scroll,
        click() {
            picker.visible = !picker.visible;
            if (picker.visible) reveal(page, made);
            else scroll.by(0);
        }
    });
    page.follow(() => {
        if (setting.value !== mine) [hue, strength, light] = toHsv(mine = setting.value);
        swatch.redraw();
        if (picker.visible) for (const paintAgain of bars) paintAgain();
        if (typing.field !== code && code.value !== setting.value) code.value = setting.value;
    });
    return made;
}

function text(page: Page, setting: Setting<string>, { label, description, maxLength }: TextOptions) {
    const compact = inline(page), width = compact ? Math.round(page.width * .58) : page.width;
    const field = new Field(page.ui, width, { label, value: setting.value, maxLength, scroll: page.scroll, onInput: value => setting.set(value) });
    page.follow(() => { if (typing.field !== field && field.value !== setting.value) field.value = setting.value; });
    if (compact) return inlineRow(page, label, description, field.node, setting).made;
    const { made } = block(page, label, description);
    made.add(field.node);
    return made;
}

function list(page: Page, setting: Setting<readonly string[]>, { label, description, hint }: ListOptions) {
    const { ui, brush, width, scroll } = page, { made } = block(page, label, description, undefined, 0, setting), { colors, sizes: { control: height } } = theme;
    const lines = made.add(ui.column([], { layout: { width, gap: 3 } }));
    let shown: readonly string[], next: Field;
    const write = (at: number, value: string) => {
        const all = [...setting.value];
        all[at] = value.trim();
        setting.set(all.filter(Boolean));
    };
    const fill = () => {
        shown = setting.value;
        while (lines.children.length) lines.children[0].dispose();
        shown.forEach((value, i) => {
            const field = new Field(ui, width - 17, {
                label: label + " " + (i + 1), value, scroll,
                onEnd: now => { if (now.trim() !== value) write(i, now); }
            });
            const remove = brush.draw(14, height, () => brush.cross(7, height / 2, 2.5, over.value > 0.5 ? colors.accent : colors.faint), width - 14);
            const over = hovered(ui, remove);
            usable(ui, remove, { scroll, hover: over.set, click: () => write(i, "") });
            lines.add(ui.group([field.node, remove], { layout: { width, height } }));
        });
        next = new Field(ui, width, {
            label: label + ", another one", value: "", hint: hint ?? "Add another", scroll,
            onEnd(value, enter) {
                if (!value.trim()) return;
                write(shown.length, value);
                reveal(page, made);
                // Enter goes on with the next one, so a long list needs no pointer.
                if (enter) next.begin();
            }
        });
        lines.add(next.node);
    };
    fill();
    page.follow(() => {
        if (setting.value === shown) return;
        fill();
        scroll.by(0);
    });
    return made;
}

/** The control that fits a setting. */
export function settingControl(page: Page, setting: Setting<unknown>): HudNode {
    const { options } = setting;
    if ("choices" in options) return choice(page, setting as Setting<string>, options);
    if ("min" in options) return slider(page, setting as Setting<number>, options);
    if ("color" in options) return color(page, setting as Setting<string>, options);
    if (typeof options.default === "boolean") return toggle(page, setting as Setting<boolean>);
    if (typeof options.default === "string") return text(page, setting as Setting<string>, options as TextOptions);
    return list(page, setting as Setting<readonly string[]>, options as ListOptions);
}

/** The button that waits for the player's next key. */
export function keyControl(page: Page, key: KeyBind): HudNode {
    const { ui, brush, scroll } = page, { colors, shape, fonts, sizes: { control: height } } = theme;
    const compact = inline(page), width = compact ? Math.round(Math.min(96, page.width * .45)) : page.width;
    let waiting = false;
    const row = brush.draw(width, height, () => {
        drawField(brush, width, height, waiting);
        if (waiting || over.value) brush.round(0, 0, width, height, shape.controlRadius, waiting ? colors.chosen : faded(colors.hover, over.value));
        brush.text(brush.fit(waiting ? "Press a key" : key.label, width - 10), width / 2, (height - fonts.textSize) / 2, { align: "center", color: waiting ? colors.text : colors.accent });
    });
    const over = hovered(ui, row), shared = help(page, "Something else uses this key too.");
    const compactKey = compact ? inlineRow(page, key.options.label, undefined, row, {
        get changed() { return !waiting && key.code !== key.options.default; },
        reset() {
            key.rebind(key.options.default);
            check();
        }
    }) : undefined;
    const made = compactKey?.made ?? block(page, key.options.label).made;
    if (!compact) made.add(row);
    made.add(shared);
    const line = Number(made.layout.height);
    if (compact) shared.setLayout({ y: line + 1 });
    const check = () => {
        shared.visible = keys.some(other => other !== key && other.code === key.code);
        if (compact) {
            made.setLayout({ height: line + (shared.visible ? shared.prepareText(page.width).height + 1 : 0) });
            compactKey.refresh();
        }
        row.redraw();
    };
    check();
    usable(ui, row, {
        scroll,
        hover: over.set,
        click() {
            page.nextKey(code => {
                waiting = false;
                if (code) key.rebind(code);
                check();
            });
            waiting = true;
            compactKey?.refresh();
            row.redraw();
        }
    });
    page.follow(check);
    return made;
}
