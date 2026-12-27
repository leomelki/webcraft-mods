import { type HudDrawing, type KeyBind, keyName, rgba } from "webcraft";
import type { GameSession } from "webcraft/game";
import { feature } from "../core/feature";
import { HUD_BACKGROUND, HUD_TEXT, type Color } from "../core/theme";
import { Widget } from "../core/widget";
import { left, right, trackClicks } from "../hud/counters";

const keys = feature("keys");
trackClicks("keys", keys);
const movement = keys.setting("movement", { label: "Show Movement Keys", default: true });
const mouse = keys.setting("mouse", { label: "Show Clicks", default: true });
const cps = keys.setting("cps", { label: "Show CPS", default: true, showIf: () => mouse.value });
const only = keys.setting("only", { label: "Click Counts Only", default: false, showIf: () => mouse.value && cps.value });
const jump = keys.setting("jump", { label: "Show Space Bar", default: true });
const thickness = keys.setting("thickness", { label: "Space Bar Thickness", default: 1, min: 1, max: 5, showIf: () => jump.value });
const sneak = keys.setting("sneak", { label: "Show Sneak", default: false });
const tracker = keys.setting("tracker", { label: "Mouse Tracker", default: false });
const sensitivity = keys.setting("sensitivity", { label: "Tracker Sensitivity", default: 1, min: .1, max: 3, step: .1, showIf: () => tracker.value });
let dx = 0, dy = 0, tx = 0, ty = 0;
export function trackMotion(x: number, y: number) {
    if (!keys.on || !tracker.value) return;
    dx += x;
    dy += y;
}
const animate = keys.setting("animate", { label: "Animate", default: true });
const duration = keys.setting("duration", { label: "Duration", default: 190, min: 50, max: 500, step: 10, format: n => n + " ms", showIf: () => animate.value });
const shadow = keys.setting("shadow", { label: "Text Shadow", default: true });
const idle = keys.setting("background", { label: "Background Color", default: "#000000", color: true });
const pressed = keys.setting("pressed", { label: "Background Pressed Color", default: "#ffffff", color: true });
const label = keys.setting("color", { label: "Text Color", default: "#ffffff", color: true });
const active = keys.setting("active", { label: "Text Pressed Color", default: "#000000", color: true });
const names = ["W", "S", "A", "D", "Space", "Shift", "LMB", "RMB"];
const bindings = ["", "", "", "", "", ""];
export const lights = new Float32Array(8);
let previous = 0, dirty = true, leftRate = -1, rightRate = -1, lmb = "", rmb = "";
let fill: Color, glow: Color, ink: Color, lit: Color;
for (const setting of keys.settings) setting.onChange(() => { dirty = true; });
/** Words that fit on a tile. Letters come from the player's keyboard. */
const SHORT: Readonly<Record<string, string>> = {
    Space: "Space", ShiftLeft: "Shift", ShiftRight: "Shift", ControlLeft: "Ctrl", ControlRight: "Ctrl",
    ArrowLeft: "←", ArrowUp: "↑", ArrowRight: "→", ArrowDown: "↓"
};
function name(i: number, game: GameSession, control: KeyBind, look: boolean) {
    if (!look && bindings[i] === control.binding) return;
    bindings[i] = control.binding;
    const next = SHORT[control.binding] ?? keyName(game, control).slice(0, 5);
    if (names[i] === next) return;
    names[i] = next;
    dirty = true;
}

new Widget(keys, { ax: 0, ay: 0, x: 0, y: 7, scale: 1 }, ui => {
    lights.fill(0);
    dx = dy = tx = ty = 0;
    dirty = true;
    return ui.draw(0, 0, draw => {
        if (!fill) return;
        function tile(i: number, x: number, y: number, width: number, height: number) {
            const amount = lights[i];
            draw.rect(x, y, width, height, fill);
            if (amount > 0) draw.rect(x, y, width, height, [glow[0], glow[1], glow[2], glow[3] * amount]);
            const color = amount > .5 ? lit : ink, mid = x + width / 2;
            if (i === 4 && bindings[i] === "Space") {
                draw.rect(mid - 8, y + Math.floor((height - thickness.value) / 2), 16, thickness.value, color);
                return;
            }
            const clicks = i >= 6 && cps.value;
            const size = clicks || names[i].length > 2 ? 7 : 8;
            const paint = { align: "center", shadow: shadow.value, color } as const;
            if (!clicks || !only.value) draw.text(names[i], mid, clicks ? y + 1 : y + Math.floor((height - size) / 2), { ...paint, size });
            if (clicks) draw.text(i === 6 ? lmb : rmb, mid, only.value ? y + 6 : y + 10, { ...paint, size: 6 });
        }
        let y = 0;
        if (movement.value) {
            tile(0, 19, 0, 18, 18);
            tile(1, 19, 19, 18, 18);
            tile(2, 0, 19, 18, 18);
            tile(3, 38, 19, 18, 18);
            y = 38;
        }
        if (mouse.value) {
            tile(6, 0, y, 27.5, 18);
            tile(7, 28.5, y, 27.5, 18);
            y += 19;
        }
        if (jump.value) tile(4, 0, y, sneak.value ? 28 : 56, 12);
        if (sneak.value) tile(5, jump.value ? 29 : 0, y, jump.value ? 27 : 56, 12);
        if (tracker.value) {
            if (jump.value || sneak.value) y += 13;
            draw.rect(19, y, 18, 18, fill);
            draw.line(28, y + 9, 28 + tx, y + 9 + ty, glow);
            draw.rect(27 + tx, y + 8 + ty, 2, 2, ink);
        }
    });
}, {
    tick(node, game) {
        const now = performance.now(), k = game.configuration.controls;
        // The game learns what is printed on the keys while the player types.
        const look = game.ticks % 20 === 0;
        name(0, game, k.forward, look);
        name(1, game, k.backward, look);
        name(2, game, k.left, look);
        name(3, game, k.right, look);
        name(4, game, k.jump, look);
        name(5, game, k.sneak, look);
        const a = left.rate(now), b = right.rate(now);
        if (dirty) {
            fill = idle.changed ? rgba(idle.value, .4) : HUD_BACKGROUND;
            glow = rgba(pressed.value, .78);
            ink = label.changed ? rgba(label.value) : HUD_TEXT;
            lit = rgba(active.value);
            const h = (movement.value ? 38 : 0) + (mouse.value ? 19 : 0) + (jump.value || sneak.value ? 13 : 0) + (tracker.value ? 19 : 0);
            node.setLayout({ width: h ? 56 : 0, height: Math.max(0, h - 1) });
        } else if (a === leftRate && b === rightRate) return;
        dirty = false;
        leftRate = a; rightRate = b;
        lmb = a + " CPS"; rmb = b + " CPS";
        (node as HudDrawing).redraw();
    },
    frame(node, game, now) {
        const k = game.configuration.controls;
        const mask = game.menus.current ? 0 :
            +k.forward.pressed | +k.backward.pressed << 1 | +k.left.pressed << 2 | +k.right.pressed << 3 |
            +k.jump.pressed << 4 | +k.sneak.pressed << 5 | +game.interaction.attackHeld << 6 | +game.interaction.useHeld << 7;
        const delta = Math.min(60, Math.max(0, now - previous));
        previous = now;
        let changed = false;
        if (tracker.value) {
            const decay = Math.exp(-delta / 85), share = sensitivity.value * .18;
            const x = tx * decay + dx * share, y = ty * decay + dy * share;
            const clamp = Math.min(1, 7.5 / (Math.hypot(x, y) || 1));
            const nx = Math.abs(x) < .05 ? 0 : x * clamp, ny = Math.abs(y) < .05 ? 0 : y * clamp;
            changed = tx !== nx || ty !== ny;
            tx = nx; ty = ny;
            dx = dy = 0;
        }
        for (let i = 0; i < 8; i++) {
            const next = mask & (1 << i) ? (animate.value ? Math.min(1, lights[i] + delta / 60) : 1) : (animate.value ? Math.max(0, lights[i] - delta / duration.value) : 0);
            if (next === lights[i]) continue;
            lights[i] = next;
            changed = true;
        }
        if (changed) (node as HudDrawing).redraw();
    }
});
