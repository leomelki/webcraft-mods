import type { Brush } from "./Brush";

const circle = "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0";
const dial = circle + "M12 6v6l4 2";
const target = circle + "M12 1v6m0 10v6M1 12h6m10 0h6";
const sun = "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1";
const cube = "M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10";
const chat = "M3 4h18v13H9l-5 4v-4H3zM7 10h.2m4.7 0h.2m4.7 0h.2";
const bottle = "M9 2h6m-5 0v7l-7 11 2 2h14l2-2-7-11V2M8 14h8";
const eye = "M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0";
const bars = "M4 20v-3m5 3v-8m5 8V8m5 12V3";
export const star = "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z";
export const cog = "M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0";
const arrow = "M3 21 21 3m-7 0h7v7M3 16v5h5";
const marker = "M12 22S4 14 4 9a8 7 0 0 1 16 0q0 5-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0";
const camera = "M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0";
const symbols: Record<string, string> = {
    overlay: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
    gui_scale: "M2 9V2h7m6 0h7v7m0 6v7h-7m-6 0H2v-7M8 8h8v8H8z",
    tab: "M3 4h18v16H3zM7 8h2m4 0h4M7 12h2m4 0h4M7 16h2m4 0h4",
    menu_blur: "M12 2C8 8 4 11 4 15a8 7 0 0 0 16 0q0-4-8-13M12 9v9m-4-5v3m8-3v3",
    height_limit: "M3 3h18M12 7v14M6 13l6-6 6 6", pvp_info: bars,
    damage_tint: "M12 21 3 12C-2 4 7 0 12 7 17 0 26 4 21 12z",
    pack_display: cube, tracker: bars, action_bar: chat, debug_display: cog,
    borders: "M3 3h18v18H3zM9 3v18m6 0V3M3 9h18m0 6H3",
    combo: "M3 13v-2l8-8 3 3-8 8zM10 18l8-8 3 3-8 8zM3 21l5-5",
    fog: "M2 5h14m-9 5h15M2 15h15m-9 5h12",
    horse: "M5 22l6-10-6 2-3-3 6-7V2l7 3q7 3 6 17zM9 8h.2",
    hurt_color: "M12 2Q4 11 4 15a8 7 0 0 0 16 0q0-4-8-13M8 15q0 3 3 3",
    mask: "M2 6q10 3 20 0v6q0 9-10 3-10 6-10-3zM6 11l2 1m10-1-2 1",
    saturation: "M6 2v7m-4-7v6q4 5 8 0V2M6 11v11m13 0V2q-6 5-5 12h5",
    scroll: "M12 3v18M6 9l6-6 6 6M6 15l6 6 6-6",
    shake: "M9 4h6v16H9zM5 7l-3 5 3 5m14 0 3-5-3-5",
    totems: "M8 3h8v8H8zM3 8v6h6v7h6v-7h6V8M11 7h2",
    fps: "M2 17v-2a10 10 0 1 1 20 0v2M12 15l5-6M5 15h1m12 0h1M12 8V7M6 9l1 1M4 20h16",
    cps: "M4 2l16 11-7 1 4 7-3 1-4-7-5 5z", position: marker, waypoints: marker,
    latch: "M2 10h5l3-4 5 2 3 4 4-2M3 20h5l7-12m-4 6 5 2 2 5M18 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
    gear: "M4 3h16v10q0 5-8 9-8-4-8-9z", clock: dial, day: sun, time: sun, brightness: sun,
    play_time: dial, cooldowns: dial, stopwatch: dial + "M10 1h4", fuse: dial,
    compass: circle + "M16 7l-3 6-5 4 3-6z", angles: "M3 3v17h18M3 20 18 5M3 12q8 0 8 8",
    ping: bars, speed: "M2 7h8m-6 5h4m-6 5h8M13 5l8 7-8 7", memory: "M2 5h20v12H2zM6 9v4m4-4v4m4-4v4m4-4v4M5 17v3m5-3v3m5-3v3m4-3v3",
    effects: bottle, potions: bottle, chat, quick: chat, notes: "M4 2h16v13l-7 7H4zM13 22v-7h7M8 7h8M8 11h5",
    keys: "M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 16h8",
    attack: "M3 21 18 4l4-1-1 5L5 22M3 13l8 8", crosshair: target, inspect: target, hit_distance: arrow,
    arrows: arrow, item_size: arrow, zoom: "M16 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M14 14l8 8M9 6v6M6 9h6",
    photo: camera, freelook: eye, quicklook: eye, fov: eye, preview: eye, outline: cube, item_count: cube, world_name: cube,
    glint: star, particles: "M9 3l2 6 6 2-6 2-2 6-2-6-5-2 5-2zM19 2v5m-2-3h5M19 16v6m-3-3h6",
    light: sun, mixer: "M3 6h18M3 12h18M3 18h18M8 4v4m8 2v4m-6 2v4",
    weather: "M6 16a4 4 0 0 1 0-8 6 6 0 0 1 12 1 4 4 0 0 1 0 7zM8 19l-1 2m7-2-1 2",
    surface: "M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15", menu: cog
};

export function symbol(brush: Brush, id: string, x: number, y: number, size: number) {
    brush.symbol(symbols[id] ?? star, x, y, size, [.9, .9, .9, 1]);
}

export function brand(brush: Brush, x: number, y: number, size: number) {
    brush.symbol("M2 17V8l10-6 10 6v9M2 18h20M6 21h12M7 18a5 5 0 0 1 10 0M12 8v2M5 11l1 1m12 0 1-1", x, y, size);
}

export function wordmarkWidth(brush: Brush, size: number) {
    return brush.measure("SOLAR", size, "title") + brush.measure(" CLIENT", size);
}

export function wordmark(brush: Brush, x: number, y: number, size: number) {
    const length = brush.text("SOLAR", x, y, { role: "title", size });
    brush.text(" CLIENT", x + length, y, { size });
}
