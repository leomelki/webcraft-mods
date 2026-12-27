import type { KeyBind, Setting } from "webcraft";
import type { GameSession } from "webcraft/game";
import type { Feature } from "../core/feature";
import { on } from "../core/moments";

/** A key that works while it is held, or that switches with each press if the player prefers that. */
export class Hold {
    readonly key: KeyBind;
    private _switched = false;
    constructor(private readonly _feature: Feature, name: string, label: string, code: string,
        private readonly _sticky: Setting<boolean>, start?: (game: GameSession) => void) {
        this.key = _feature.page.key(name, {
            label, default: code,
            // While the feature is off, the key belongs to others.
            ready: () => _feature.on,
            onPress: game => {
                this._switched = !this._switched;
                if (this.active) start?.(game);
            }
        });
        _feature.enabled.onChange(() => { this._switched = false; });
        _sticky.onChange(() => { this._switched = false; });
        on("left", () => { this._switched = false; });
    }
    get active() { return this._feature.on && (this._sticky.value ? this._switched : this.key.pressed); }
}

export const sticky = (feature: Feature) => feature.setting("sticky", {
    label: "Press once instead of holding", default: false
});
