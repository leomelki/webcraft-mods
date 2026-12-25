import WebMC from "/js/mc/WebMC";
import GUIPauseMenu from "/js/mc/guis/GUIPauseMenu";
import GUIOptions from "/js/mc/guis/GUIOptions";
import InGameHud from "/js/mc/renderer/overlay/InGameHud";
import HudPlayerList from "/js/mc/renderer/overlay/HudPlayerList";
import HudScreenEffects from "/js/mc/renderer/overlay/overlays/HudScreenEffects";
import ScreenEffects from "/js/mc/renderer/overlay/overlays/ScreenEffects";
import { Mixin, WrapCall, WrapValue } from "webcraft";
import { feature } from "../core/feature";
import { playing } from "./playing";

const percent = (value: number) => value + "%";

export const overlay = feature("overlay");
const fire = overlay.setting("fire", { label: "Fire Height (Overlay)", default: 50, min: 0, max: 100, step: 5, format: percent });
export const frost = overlay.setting("frost", { label: "Frost Overlay", default: true });
const equipment = overlay.setting("equipment", { label: "Equipment Overlays", description: "Includes the carved pumpkin mask.", default: true });
const vignette = overlay.setting("vignette", { label: "Vignette", default: true });
const portal = overlay.setting("portal", { label: "Portal Overlay", default: true });

@Mixin
class CameraOverlays extends HudScreenEffects {
    @WrapValue(HudScreenEffects, "update", "vignette =")
    solar_vignette(original: () => boolean) { return original() && (!overlay.on || vignette.value); }
    @WrapValue(HudScreenEffects, "update", "equipmentShown =")
    solar_equipment(original: () => boolean) { return original() && (!overlay.on || equipment.value); }
    @WrapValue(HudScreenEffects, "update", "frozen =")
    solar_frost(original: () => number) { return original() * (overlay.on && !frost.value ? 0 : 1); }
    @WrapValue(HudScreenEffects, "update", "alpha =")
    solar_portal(original: () => number) { return original() * (overlay.on && !portal.value ? 0 : 1); }
}

@Mixin
class FireOverlay extends ScreenEffects {
    @WrapCall(ScreenEffects, "_updateFire", "ScreenEffects._firePositions")
    solar_height(original: () => Float32Array) {
        const points = original();
        if (overlay.on) {
            const drop = (100 - fire.value) / 100;
            for (let i = 1; i < points.length; i += 3) points[i] -= drop;
        }
        return points;
    }
}
// The engine retains the fire mesh until its resources change.
for (const option of [overlay.enabled, fire]) option.onChange(() => playing?.renderer.overlay["_effects"].dispose());

export const gui = feature("gui_scale");
export const zoom = gui.setting("size", { label: "Scale", default: 100, min: 50, max: 175, step: 5, format: percent });

@Mixin
class GuiScale extends InGameHud {
    @WrapValue(InGameHud, "resize", "scale =")
    solar_scale(original: () => number) { return original() * (gui.on ? zoom.value / 100 : 1); }
}
for (const option of [gui.enabled, zoom]) option.onChange(() => {
    if (playing) playing.renderer.overlay.hud?.resize(playing.viewWidth, playing.viewHeight);
});

export const tab = feature("tab");
export const tabSize = tab.setting("size", { label: "Scale", default: 100, min: 50, max: 175, step: 5, format: percent });
export const heads = tab.setting("heads", { label: "Show Player Heads", default: true });
const indicators = tab.setting("indicators", { label: "Show Ping and Scores", default: true });

@Mixin
class TabEditor extends HudPlayerList {
    override update(roster: Parameters<HudPlayerList["update"]>[0], board: Parameters<HudPlayerList["update"]>[1],
        width: number, open: boolean, tick: number, now: number, skinParts: (name: string) => number) {
        const scale = tab.on ? tabSize.value / 100 : 1;
        if (open) {
            if ((this.layout.scale ?? 1) !== scale) this.setLayout({ scale });
            this["_heads"].visible = !tab.on || heads.value;
            this["_indicators"].visible = !tab.on || indicators.value;
        }
        super.update(roster, board, width / scale, open, tick, now, skinParts);
    }
}

export const blur = feature("menu_blur");
export const strength = blur.setting("strength", { label: "Blur Strength", default: 5, min: 0, max: 16, format: value => value + " px" });

@Mixin
class MenuBlur extends WebMC {
    @WrapCall(WebMC, "set currentMenu", "gui.doBlur")
    solar_blur(original: () => boolean) {
        const normal = original();
        const active = blur.on && (this.currentMenu instanceof GUIPauseMenu || this.currentMenu instanceof GUIOptions);
        this["_menuBackground"].style.backdropFilter = active ? "blur(" + strength.value + "px)" : "";
        return active ? strength.value > 0 : normal;
    }
}
