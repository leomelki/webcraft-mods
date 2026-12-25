import { rgba, type HudDrawing, itemStack, type HudItem, type HudText } from "webcraft";
import NativeLivingEntity from "/js/mc/entities/modern/NativeLivingEntity";
import NativeWorldObjectEntity from "/js/mc/entities/modern/NativeWorldObjectEntity";
import NativeVehicleMotion from "/js/mc/entities/riding/modern/VehicleMotion";
import { feature } from "../core/feature";
import { readout } from "../core/readout";
import { Widget } from "../core/widget";
import { HUD_TEXT } from "../core/theme";
import "./places";
import "./terrain";

export const inspect = feature("inspect");
const blocks = inspect.setting("blocks", { label: "Show Blocks", default: true });
const entities = inspect.setting("entities", { label: "Show Entities", default: true });
const showIcon = inspect.setting("icon", { label: "Show Icon", default: true });
const background = inspect.setting("background", { label: "Show Background", default: true });
const fill = inspect.setting("fill", { label: "Background Color", default: "#000000", color: true, showIf: () => background.value });
const opacity = inspect.setting("opacity", { label: "Background Opacity", default: 50, min: 0, max: 100, showIf: () => background.value });
const border = inspect.setting("border", { label: "Border", default: false });
const stroke = inspect.setting("stroke", { label: "Border Color", default: "#ffffff", color: true, showIf: () => border.value });
const thickness = inspect.setting("thickness", { label: "Border Thickness", default: 1, min: .5, max: 3, step: .5, showIf: () => border.value });
let label: HudText, icon: HudItem, last = "", plate: HudDrawing;
for (const setting of inspect.settings) setting.onChange(() => { last = undefined; });
new Widget(inspect, { ax: .5, ay: 0, x: 0, y: 0, scale: 1 }, ui => {
    last = undefined;
    icon = ui.item("compass", { layout: { x: 2, y: 2 } });
    label = ui.text("", { size: 8, color: HUD_TEXT, layout: { x: 22, y: 6 } });
    plate = ui.draw(140, 20, draw => {
        const { width, height } = plate.frame;
        if (background.value) draw.rect(0, 0, width, height, rgba(fill.value, opacity.value / 100));
        if (border.value) {
            const edge = rgba(stroke.value), t = thickness.value;
            draw.rect(0, 0, width, t, edge);
            draw.rect(0, height - t, width, t, edge);
            draw.rect(0, t, t, height - 2 * t, edge);
            draw.rect(width - t, t, t, height - 2 * t, edge);
        }
    });
    return ui.group([plate, icon, label],
        { layout: { width: 140, height: 20 }, opacity: 0 });
}, {
    tick(node, game) {
        const { target, entityTarget } = game.interaction;
        const entity = entityTarget?.entity;
        const id = entity ? !entities.value ? "" : entity.isPlayer ? "player" :
            entity instanceof NativeLivingEntity || entity instanceof NativeWorldObjectEntity ? entity.nativeTypeName : ""
            : target && blocks.value ? game.world.blockStates.name(game.world.getBlockCompleteId(target.x, target.y, target.z)) : "";
        const key = (entity ? "entity:" : "") + id;
        if (last === key) return;
        last = key;
        node.opacity = id ? 1 : 0;
        if (!id) return;
        const name = id.replace(/^minecraft:/, "");
        const stack = entity && itemStack(game, name + "_spawn_egg") || itemStack(game, name);
        icon.set(stack || (entity ? "player_head" : "bricks"));
        label.text = name.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
        icon.visible = showIcon.value;
        const x = showIcon.value ? 22 : 5, height = showIcon.value ? 20 : 16;
        label.setLayout({ x, y: (height - 8) / 2 });
        const width = label.prepareText().width + x + 5;
        plate.setLayout({ width, height });
        plate.redraw();
        node.setLayout({ width, height });
    }
});

export const fuse = feature("fuse");
readout(fuse, { ax: .5, ay: 0, x: 0, y: 46 }, ({ world, player }) => {
    let ticks = Infinity;
    for (const e of world.entitiesList) {
        if (e instanceof NativeWorldObjectEntity && e.nativeTypeName === "minecraft:tnt" && e.fuse > 0 &&
            Math.hypot(e.x - player.x, e.y - player.y, e.z - player.z) <= 16) ticks = Math.min(ticks, e.fuse);
    }
    return ticks < Infinity ? "TNT  " + (ticks / 20).toFixed(2) + " s" : "";
});

export const horse = feature("horse");
readout(horse, { ax: .5, ay: 0, x: 0, y: 63 }, ({ player }) => {
    const ride = player.getRidingVehicle(), motion = ride?.vehicleMotion;
    if (!(ride instanceof NativeLivingEntity) || !ride.nativeTypeName.endsWith("horse") || !(motion instanceof NativeVehicleMotion)) return "";
    const stats = motion.mount?.attributes;
    return "HP " + Math.ceil(motion.health) + "/" + motion.maxHealth +
        (stats ? "   Speed " + stats.attributeSpeed.toFixed(3) + "   Jump " + stats.jumpStrength.toFixed(2) : "");
});
