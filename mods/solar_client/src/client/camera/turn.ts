import CameraState from "/js/mc/renderer/engine/modern/CameraState";
import type { CameraActor } from "/js/mc/entities/modern/EntityView";
import { Mixin, WrapCall } from "webcraft";

/** How far the camera is turned away from where the player looks, in degrees. Only the picture uses it. */
export const turn = { yaw: 0, pitch: 0, back: 0 };

@Mixin
class TurnedCamera extends CameraState {
    @WrapCall(CameraState, "updatePosition", "EntityView.yaw")
    solar_yaw(original: (actor: CameraActor, partial: number) => number, actor: CameraActor, partial: number) {
        const yaw = original(actor, partial), extra = turn.yaw + turn.back;
        return extra !== 0 && actor === this._game.player ? Math.fround(yaw + extra) : yaw;
    }
    @WrapCall(CameraState, "updatePosition", "EntityView.pitch")
    solar_pitch(original: (actor: CameraActor, partial: number) => number, actor: CameraActor, partial: number) {
        const pitch = original(actor, partial);
        return turn.pitch !== 0 && actor === this._game.player
            ? Math.max(-90, Math.min(90, Math.fround(pitch + turn.pitch))) : pitch;
    }
}
