import { CameraView } from "/js/mc/client/GameSettings";
import type LocalPlayer from "/js/mc/entities/player/modern/LocalPlayer";
import MovementMath from "/js/mc/entities/player/modern/MovementMath";
import { feature } from "../core/feature";
import { whileOn } from "../core/moments";
import { Hold, sticky } from "./hold";
import { turn } from "./turn";
import { borrowView } from "./view";

const look = feature("freelook");
const from = look.setting("from", {
    label: "View", default: "behind", choices: { behind: "From behind", same: "Do not change it" }
});
const back = look.setting("back", {
    label: "Turn back", default: "soft", choices: { instant: "At once", soft: "Softly" }
});

export const freeLookKey: Hold = new Hold(look, "freelook", "Free look", "KeyV", sticky(look), game => {
    if (from.value === "behind" && game.gameSettings.cameraView === CameraView.FIRST_PERSON)
        borrowView(game, CameraView.THIRD_PERSON, freeLookKey);
});
look.enabled.onChange(() => { turn.yaw = turn.pitch = 0; });

/** Turn the camera instead of the player. */
export function lookFreely(player: LocalPlayer, sensitivity: number, deltaX: number, deltaY: number) {
    const pitch = player.networkPitch;
    turn.yaw += MovementMath.turnDelta(deltaX, sensitivity);
    turn.pitch = Math.max(-90, Math.min(90, pitch + turn.pitch + MovementMath.turnDelta(deltaY, sensitivity))) - pitch;
}

let then = 0;
whileOn(look, "frame", () => {
    if (freeLookKey.active || (turn.yaw === 0 && turn.pitch === 0)) { then = 0; return; }
    const now = performance.now(), seconds = then ? Math.min(.1, (now - then) / 1000) : 0;
    then = now;
    // Several turns in one direction come back the short way.
    turn.yaw -= Math.round(turn.yaw / 360) * 360;
    const left = back.value === "instant" ? 0 : Math.exp(-seconds * 16);
    turn.yaw *= left;
    turn.pitch *= left;
    if (Math.abs(turn.yaw) + Math.abs(turn.pitch) < .05) turn.yaw = turn.pitch = 0;
});
