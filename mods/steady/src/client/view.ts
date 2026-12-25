import LocalPlayer from "/js/mc/entities/player/modern/LocalPlayer";
import { Mixin } from "webcraft";
import { strength } from "./mod";

@Mixin
class SteadyView extends LocalPlayer {
    override getMovementFovModifier() {
        // 1 means no zoom. Scale what the game and other mods ask for.
        return 1 + (super.getMovementFovModifier() - 1) * strength.value / 100;
    }
}
