import type { CameraView } from "/js/mc/client/GameSettings";
import type WebMC from "/js/mc/WebMC";
import { on } from "../core/moments";
import type { Hold } from "./hold";

let owner: Hold | undefined, stop: () => void, before: CameraView, shown: CameraView;

/** Show another view for as long as this key is active. */
export function borrowView({ gameSettings }: WebMC, view: CameraView, key: Hold) {
    if (!owner) {
        before = gameSettings.cameraView;
        stop = on("frame", giveBack);
    }
    owner = key;
    shown = view;
    if (gameSettings.cameraView !== view) gameSettings.cameraView = view;
}

// Leaving the window lets go of a key without a release, and a feature can be switched off. So look at the key itself.
function giveBack({ gameSettings }: WebMC) {
    if (owner.active) return;
    owner = undefined;
    stop();
    // The player may have chosen another view in the meantime. Then that one stays.
    if (gameSettings.cameraView === shown && shown !== before) gameSettings.cameraView = before;
}
