import type { FogView } from "/js/mc/renderer/fog/modern/FogFrame";
import PlayerInventory from "/js/mc/client/inventories/PlayerInventory";
import CameraState from "/js/mc/renderer/engine/modern/CameraState";
import { Mixin } from "webcraft";
import { feature } from "../core/feature";
import { whileOn } from "../core/moments";
import { Hold, sticky } from "./hold";

const zoom = feature("zoom");
const strength = zoom.setting("strength", {
    label: "How close", default: 4, min: 1.5, max: 12, step: .5, format: value => value + "×"
});
const glide = zoom.setting("glide", {
    label: "Movement", default: "quick", choices: { instant: "At once", quick: "Quick", slow: "Slow" }
});
const wheel = zoom.setting("wheel", {
    label: "Wheel zooms further", description: "Turn the mouse wheel while you zoom. The hotbar stays as it is.", default: true
});
const calm = zoom.setting("calm", {
    label: "Slower mouse", description: "At 100% the picture moves as fast under the mouse as without zoom.",
    default: 100, min: 0, max: 100, step: 5, format: value => value + "%"
});
const smooth = zoom.setting("smooth", {
    label: "Smooth mouse", description: "The camera follows the mouse softly while you zoom.", default: false
});

const FURTHEST = 1.25, CLOSEST = 40, STEP = 1.25;
/** How fast each movement gets there. */
const SPEED = { instant: 1e4, quick: 15, slow: 5 } as const;

/** What the key asks for. The wheel changes it until the next press. */
let wanted = strength.value;
/** How much closer things are in this frame. Exactly 1 without zoom. */
let factor = 1;
let then = 0, restX = 0, restY = 0, following = false;

const zoomKey = new Hold(zoom, "zoom", "Zoom", "KeyC", sticky(zoom), () => { wanted = strength.value; });
strength.onChange(value => { wanted = value; });
zoom.enabled.onChange(() => { factor = 1; restX = restY = 0; });

/** The share of a mouse movement that counts. */
export const mouseShare = () => factor === 1 ? 1 : 1 + (1 / factor - 1) * calm.value / 100;
/** Keep a movement for the next frames if the player wants it smooth. Returns whether it did. */
export function soften(deltaX: number, deltaY: number) {
    if (factor === 1 || following || !smooth.value) return false;
    restX += deltaX;
    restY += deltaY;
    return true;
}

whileOn(zoom, "frame", game => {
    const now = performance.now(), seconds = Math.min(.1, (now - then) / 1000);
    then = now;
    const target = zoomKey.active ? wanted : 1;
    if (factor !== target) {
        factor = target + (factor - target) * Math.exp(-seconds * SPEED[glide.value]);
        if (Math.abs(factor - target) < .003) factor = target;
    }
    if (restX === 0 && restY === 0) return;
    const share = Math.abs(restX) + Math.abs(restY) < .05 ? 1 : 1 - Math.exp(-seconds * 9);
    // The share of the zoom was taken off when the movement came in.
    const x = restX * share, y = restY * share, undo = mouseShare();
    restX -= x;
    restY -= y;
    following = true;
    game.player.addAngles(x / undo, y / undo);
    following = false;
});

@Mixin
class ZoomLens extends CameraState {
    override prepare(partialTicks: number, previousMedium?: FogView["medium"]) {
        const fov = super.prepare(partialTicks, previousMedium);
        return factor === 1 ? fov : Math.atan(Math.tan(fov * Math.PI / 360) / factor) * 360 / Math.PI;
    }
}

@Mixin
class ZoomWheel extends PlayerInventory {
    override scrollSelection(steps: number) {
        // While zooming the wheel belongs to the zoom.
        if (zoomKey.active && wheel.value) wanted = Math.max(FURTHEST, Math.min(CLOSEST, wanted * STEP ** -steps));
        else super.scrollSelection(steps);
    }
}
