import type { Feature } from "../core/feature";
import { whileOn } from "../core/moments";
import BlockInteraction from "/js/mc/client/interaction/BlockInteraction";
import { Mixin, Priority } from "webcraft";

class Clicks {
    private readonly times = new Float64Array(64);
    private next = 0;
    clear() { this.times.fill(0); }
    add() { this.times[this.next++ & 63] = performance.now(); }
    rate(now: number) {
        let count = 0;
        for (let i = 0; i < 64; i++) if (this.times[i] && now - this.times[i] < 1000) count++;
        return count;
    }
}
export const left = new Clicks(), right = new Clicks();
export let fps = 0;
let frames = 0, since = 0, rates = false, keys = false;

export function measureFrames(feature: Feature) {
    const reset = () => { frames = fps = since = 0; };
    feature.enabled.onChange(reset);
    whileOn(feature, "joined", reset);
    whileOn(feature, "frame", frame);
}
function frame() {
    const now = performance.now();
    if (!since) { since = now; return; }
    frames++;
    if (now - since < 500) return;
    fps = Math.round(frames * 1000 / (now - since));
    frames = 0;
    since = now;
}
export function trackClicks(source: "rates" | "keys", feature: Feature) {
    const update = (on: boolean) => {
        if (source === "keys") keys = on;
        else rates = on;
        if (!rates && !keys) clear();
    };
    const clear = () => { left.clear(); right.clear(); };
    update(feature.on);
    feature.enabled.onChange(update);
    whileOn(feature, "left", clear);
}

// Observe the game's mouse controls so that menu clicks never count.
type Source = Parameters<BlockInteraction["setAttack"]>[1];
@Mixin
@Priority("watch")
class Buttons extends BlockInteraction {
    override setAttack(held: boolean, source: Source = "mouse") {
        super.setAttack(held, source);
        if ((rates || keys) && held && source === "mouse" && this.attackHeld) left.add();
    }
    override setUse(held: boolean, source: Source = "mouse") {
        super.setUse(held, source);
        if ((rates || keys) && held && source === "mouse" && this.useHeld) right.add();
    }
}
