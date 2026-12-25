import type SessionLocalPlayer from "/js/mc/entities/player/modern/LocalPlayer";
import type NativeWorldEnvironment from "/js/mc/world/modern/WorldEnvironment";
import { feature } from "../core/feature";
import { appearance, readout } from "../core/readout";
import { Widget } from "../core/widget";
import { HUD_BACKGROUND, ACCENT, DEEP_ACCENT, HUD_TEXT } from "../core/theme";
import { cached, elapsed, title, two } from "./format";
import * as counters from "./counters";
import { rgba, type HudDrawing } from "webcraft";

const left = (y: number) => ({ ax: 0, ay: 0, x: 0, y });
const right = (y: number) => ({ ax: 1, ay: 0, x: 0, y });
const fps = feature("fps");
counters.measureFrames(fps);
const showFps = fps.setting("show_text", { label: "Show FPS Text", default: true });
const reverse = fps.setting("reverse", { label: "Reverse Text", default: false, showIf: () => showFps.value });
const frames = cached(n => n + " FPS"), reversed = cached(n => "FPS: " + n);
readout(fps, right(-2), () => !showFps.value ? String(counters.fps) : reverse.value ? reversed(counters.fps) : frames(counters.fps));

const cps = feature("cps");
const both = cps.setting("both", { label: "Right CPS", default: false });
const includeLeft = cps.setting("left", { label: "Left CPS", default: true, showIf: () => both.value });
const showCps = cps.setting("show_text", { label: "Show CPS Text", default: true });
counters.trackClicks("rates", cps);
let primary = -1, secondary = -1, clickText = "";
showCps.onChange(() => { primary = -2; });
readout(cps, right(-1), () => {
    const now = performance.now(), a = both.value && !includeLeft.value ? -1 : counters.left.rate(now), b = both.value ? counters.right.rate(now) : -1;
    if (primary !== a || secondary !== b) {
        primary = a; secondary = b;
        clickText = (a < 0 ? String(b) : a + (b < 0 ? "" : " | " + b)) + (showCps.value ? " CPS" : "");
    }
    return clickText;
});

const position = feature("position");
const decimals = position.setting("decimals", { label: "Decimal Coordinates", default: false });
const axes = position.setting("axes", { label: "Show Axis Labels", default: true });
const visible = ["X", "Y", "Z"].map(axis => position.setting("show_" + axis.toLowerCase(), { label: "Show " + axis, default: true }));
const showChunks = position.setting("chunks", { label: "Show C", default: true, description: "Visible and loaded chunk sections." });
const showDirection = position.setting("direction", { label: "Show Direction", default: true });
const showBiome = position.setting("biome", { label: "Show Biome", default: true });
const showLabel = position.setting("biome_label", { label: "Show Biome Label", default: true, showIf: () => showBiome.value });
const biomeColor = position.setting("biome_color", { label: "Biome Color", default: "#7fb238", color: true, showIf: () => showBiome.value });
const style = appearance(position);
const xyz = ["", "", ""];
let px: number, py: number, pz: number, heading = 0, biome = "", biomeName = "", chunks = "", sampled = -1, dirty = true;
let width = 0, height = 0;
const headings = ["S", "SW", "W", "NW", "N", "NE", "E", "SE"];
const formatAxis = (axis: string, value: number) => (axes.value ? axis + ": " : "") + (decimals.value ? value.toFixed(2) : value);
new Widget(position, { ...left(2), scale: 1 }, ui => {
    dirty = true;
    sampled = -1;
    return ui.draw(0, 0, draw => {
        style.paint(draw, width, height);
        const paint = { size: 8, color: style.color, shadow: style.shadow };
        let y = 2;
        for (let i = 0; i < 3; i++) if (visible[i].value) {
            draw.text(xyz[i], 3, y, paint);
            y += 11;
        }
        if (showChunks.value) {
            draw.text(chunks, 3, y, paint);
            y += 11;
        }
        if (showBiome.value && biomeName) {
            const prefix = showLabel.value ? draw.text("Biome: ", 3, y, paint) : 0;
            draw.text(biomeName, 3 + prefix, y, { ...paint, color: rgba(biomeColor.value) });
        }
        if (showDirection.value) draw.text(headings[heading], width - 9, Math.min(13, (height - 8) / 2), { ...paint, align: "center" });
    });
}, { tick(node, { player, renderer, world, ticks }) {
    const x = decimals.value ? Math.round(player.x * 100) / 100 : Math.floor(player.x);
    const y = decimals.value ? Math.round(player.y * 100) / 100 : Math.floor(player.y);
    const z = decimals.value ? Math.round(player.z * 100) / 100 : Math.floor(player.z);
    const direction = showDirection.value ? Math.round((player as SessionLocalPlayer).networkYaw / 45) & 7 : 0;
    if (showChunks.value && (dirty || sampled < 0 || ticks - sampled >= 10)) {
        const columns = world.worldRenderer._chunkBulkColumns;
        let seen = 0, total = 0;
        for (const column in columns) for (const section of columns[column].chunks) {
            if (!section || section.empty) continue;
            total++;
            if (section.visible) seen++;
        }
        const next = "C: " + seen + "/" + total;
        dirty ||= chunks !== next;
        chunks = next;
        sampled = ticks;
    }
    const current = showBiome.value ? world.biomeDefinitions?.[world.getBiomeId(Math.floor(player.x), Math.floor(player.z), Math.floor(player.y))]?.name ?? "" : "";
    if (!dirty && x === px && y === py && z === pz && heading === direction && biome === current) return;
    if (biome !== current) {
        biome = current;
        biomeName = title(current).replace(/ [a-z]/g, word => word.toUpperCase());
    }
    heading = direction;
    if (dirty || x !== px) xyz[0] = formatAxis("X", x);
    if (dirty || y !== py) xyz[1] = formatAxis("Y", y);
    if (dirty || z !== pz) xyz[2] = formatAxis("Z", z);
    px = x; py = y; pz = z;
    dirty = false;
    const font = renderer.overlay.hud.font;
    let lines = 0;
    width = 0;
    for (let i = 0; i < 3; i++) if (visible[i].value) {
        width = Math.max(width, font.prepare(xyz[i], 8).width);
        lines++;
    }
    if (showChunks.value) {
        width = Math.max(width, font.prepare(chunks, 8).width);
        lines++;
    }
    if (biomeName) {
        width = Math.max(width, font.prepare(biomeName, 8).width + (showLabel.value ? font.prepare("Biome: ", 8).width : 0));
        lines++;
    }
    width += (showDirection.value ? 16 : 0) + (lines ? 6 : 0);
    height = width ? Math.max(1, lines) * 11 + 1 : 0;
    if (node.layout.width !== width || node.layout.height !== height) node.setLayout({ width, height });
    (node as HudDrawing).redraw();
} });
for (const setting of position.settings) setting.onChange(() => { dirty = true; });
style.watch(() => { dirty = true; });

const clock = feature("clock");
const seconds = clock.setting("seconds", { label: "Show seconds", default: false });
const local = cached(() => {
    const now = new Date();
    return two(now.getHours()) + ":" + two(now.getMinutes()) + (seconds.value ? ":" + two(now.getSeconds()) : "");
});
readout(clock, right(0), () => local(Math.floor(Date.now() / (seconds.value ? 1000 : 60000))));

const compass = feature("compass");
const label = { size: 8, color: HUD_TEXT, align: "center" } as const;
const north = { ...label, color: ACCENT };
let yaw = 0;
new Widget(compass, { ax: .5, ay: 0, x: 0, y: 0, scale: 1 }, ui => ui.draw(145, 19, draw => {
    draw.rect(0, 0, 145, 19, HUD_BACKGROUND);
    for (let i = Math.ceil((yaw - 66) / 15); i * 15 <= yaw + 66; i++) {
        const x = 72 + i * 15 - yaw;
        if (i % 3 === 0) {
            const index = (i / 3) & 7;
            draw.text(headings[index], x, 2, index === 4 ? north : label);
            draw.rect(x, 11, 1, 4, ACCENT);
        } else draw.rect(x, 13, 1, 2, HUD_TEXT);
    }
    draw.rect(70, 17, 5, 2, DEEP_ACCENT);
    draw.rect(72, 15, 1, 2, DEEP_ACCENT);
}), { frame(node, game) {
    const next = Math.round((game.player as SessionLocalPlayer).networkYaw % 360);
    if (next !== yaw) { yaw = next; (node as HudDrawing).redraw(); }
} });

const angles = feature("angles");
let lastYaw: number, lastPitch: number, angleText = "";
readout(angles, left(3), ({ player }) => {
    const view = player as SessionLocalPlayer;
    const y = Math.round(((view.networkYaw % 360 + 540) % 360 - 180) * 10), p = Math.round(view.networkPitch * 10);
    if (lastYaw !== y || lastPitch !== p) {
        lastYaw = y; lastPitch = p;
        angleText = "Yaw " + y / 10 + "  Pitch " + p / 10;
    }
    return angleText;
});

const ping = feature("ping");
const latency = cached(n => n <= 0 ? "Ping: ... ms" : "Ping: " + n + " ms");
readout(ping, left(4), game => latency(game.world.playerList.getItemByUuid(game.player.uuid)?.ping ?? -1));

type Heap = { memory?: { usedJSHeapSize: number } };
if (Number.isFinite((performance as Heap).memory?.usedJSHeapSize)) {
    const memory = feature("memory");
    const usage = cached(n => "Mem: " + n + " MB");
    readout(memory, left(5), () => {
        const bytes = (performance as Heap).memory?.usedJSHeapSize;
        return Number.isFinite(bytes) ? usage(Math.round(bytes / 1048576)) : "";
    });
}

const day = feature("day");
const days = cached(n => n + (n === 1 ? " Day" : " Days"));
readout(day, right(1), game => {
    const sky = game.world.environment as NativeWorldEnvironment;
    const time = sky._clocks._states.get(sky._defaultClock);
    return time ? days(Math.floor(Number(time.ticks) / 24000)) : "";
});

const play = feature("play_time");
const session = cached(n => "Play " + elapsed(n));
readout(play, right(2), game => session(Math.floor(game.ticks / 20)));

const world = feature("world_name");
let saveId: string, name = "";
world.enabled.onChange(() => { saveId = undefined; });
readout(world, right(3), game => {
    const save = game.localWorld;
    if (!save) return game.connectionOptions?.handshakeHost ?? "";
    if (save.isTrial) return "Trial world";
    if (save.id !== saveId) {
        saveId = save.id;
        name = "";
        try {
            const last = JSON.parse(localStorage.getItem("webmc.play.recent"));
            if (last?.type === "world" && last.id === saveId && typeof last.name === "string") name = last.name;
        } catch { /* The browser may disable the recent-world shortcut. */ }
    }
    return name;
});

const speed = feature("speed");
const velocity = cached(n => n / 10 + " m/s");
readout(speed, left(6), ({ player }) => {
    const rate = Math.hypot(player.x - player.lastX, player.z - player.lastZ) * 20;
    return rate < 200 ? velocity(Math.round(rate * 10)) : "";
});

const saturation = feature("saturation");
const food = cached(n => "Saturation " + n / 10);
readout(saturation, right(4), ({ player }) => food(Math.round(player.foodSaturation * 10)));
