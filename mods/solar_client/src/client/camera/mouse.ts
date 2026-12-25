import LocalPlayer from "/js/mc/entities/player/modern/LocalPlayer";
import { trackMotion } from "../combat/keys";
import { Mixin } from "webcraft";
import { freeLookKey, lookFreely } from "./freelook";
import { mouseShare, soften } from "./zoom";

/** The only place that changes what a movement of the mouse does, for all camera tools. */
@Mixin
class CameraMouse extends LocalPlayer {
    override addAngles(deltaX: number, deltaY: number) {
        trackMotion(deltaX, deltaY);
        const share = mouseShare(), x = deltaX * share, y = deltaY * share;
        if (freeLookKey.active) lookFreely(this, this._instance.configuration.calculated.sensitivity, x, y);
        else if (!soften(x, y)) return super.addAngles(x, y);
        // The player does not turn now, so the server hears of nothing.
        super.addAngles(0, 0);
    }
}
