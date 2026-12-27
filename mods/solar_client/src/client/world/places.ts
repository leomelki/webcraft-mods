import { mod, rgba, type HudText } from "webcraft";
import type { GameSession } from "webcraft/game";
import { feature } from "../core/feature";
import { Widget } from "../core/widget";
import { HUD_BACKGROUND } from "../core/theme";

export const places = feature("waypoints");
export interface Point { name: string; color: string; x: number; y: number; z: number }
const saved = mod.stored<Record<string, Point[]>>("points", {});
if (!saved.value || typeof saved.value !== "object" || Array.isArray(saved.value)) saved.value = {};
for (const [key, points] of Object.entries(saved.value)) {
    if (!Array.isArray(points)) delete saved.value[key];
    else saved.value[key] = points.filter(p => typeof p?.name === "string" && typeof p.color === "string" &&
        /^#[0-9a-f]{6}$/i.test(p.color) && [p.x, p.y, p.z].every(Number.isSafeInteger));
}

const scope = (game: GameSession) => JSON.stringify([game.localWorld?.id, game.world.dimension]);
export const pointCount = (game: GameSession) => saved.value[scope(game)]?.length ?? 0;

/** Both the shortcut and Solar's Waypoints page use the first point as the current destination. */
export function waypoints(game: GameSession) {
    const points = saved.value[scope(game)] ??= [];
    return {
        all: points as readonly Point[],
        save(value: Point, previous?: Point) {
            if (previous) Object.assign(previous, value);
            else points.unshift(value);
            saved.save();
        },
        follow(point: Point) {
            const index = points.indexOf(point);
            if (index <= 0) return;
            points.splice(index, 1);
            points.unshift(point);
            saved.save();
        },
        remove(point: Point) {
            const index = points.indexOf(point);
            if (index < 0) return;
            points.splice(index, 1);
            saved.save();
        }
    };
}

const directions = ["S", "SW", "W", "NW", "N", "NE", "E", "SE"];
let marker: HudText;
let markerColor = "";
new Widget(places, { ax: .5, ay: 0, x: 0, y: 4, scale: 1 }, ui => {
    marker = ui.text("", { size: 8, layout: { x: 5, y: 3 } });
    markerColor = "";
    return ui.group([ui.panel(HUD_BACKGROUND, { layout: { height: 15 } }), marker], { layout: { height: 15 }, opacity: 0 });
}, {
    tick(node, game) {
        const point = saved.value[scope(game)]?.[0];
        node.opacity = point ? 1 : 0;
        if (!point) return;
        const { x, y, z } = game.player, dx = point.x + .5 - x, dz = point.z + .5 - z;
        const bearing = directions[Math.round(Math.atan2(-dx, dz) * 4 / Math.PI) & 7];
        const text = point.name + "   " + (Math.hypot(dx, dz) < 1 ? "" : bearing + "  ") +
            Math.round(Math.hypot(dx, point.y - y, dz)) + " m";
        if (point.color !== markerColor) {
            markerColor = point.color;
            marker.color = rgba(markerColor);
        }
        if (marker.text === text) return;
        marker.text = text;
        const width = marker.prepareText().width + 10;
        node.children[0].setLayout({ width });
        node.setLayout({ width });
    }
});
