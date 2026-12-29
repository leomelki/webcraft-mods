import { whileOn } from "../core/moments";
import { Mixin, Priority } from "webcraft";
import { EntityInteraction } from "webcraft/game";
import { type PacketInDamageEvent, Received } from "webcraft/packets";
import { feature } from "../core/feature";
import { readout } from "../core/readout";
import { cached } from "../hud/format";

const combo = feature("combo");
const distance = feature("hit_distance");
const stats = feature("pvp_info");
const rate = stats.setting("rate", { label: "Show Accuracy", default: true });
export let attempts = 0, landed = 0;
function resetStats() { attempts = landed = 0; target = -1; }
stats.enabled.onChange(resetStats);
whileOn(stats, "left", resetStats);
let summary = "", oldHits = -1, oldAttempts = -1;
rate.onChange(() => { oldHits = -1; });
readout(stats, { ax: 1, ay: 0, x: 0, y: 15 }, () => {
    if (oldHits !== landed || oldAttempts !== attempts) {
        oldHits = landed;
        oldAttempts = attempts;
        summary = "Hits: " + landed + "/" + attempts + (rate.value ? "  " + (attempts ? Math.round(100 * landed / attempts) : 0) + "%" : "");
    }
    return summary;
});
let playerId = -1, target = -1, sent = 0, reach = 0, confirmed = 0;
export let hits = 0, lastHit = -1;
function reset() {
    hits = 0;
    target = lastHit = -1;
}
combo.enabled.onChange(() => { hits = 0; target = -1; });
distance.enabled.onChange(() => { lastHit = -1; target = -1; });
whileOn(combo, "left", reset);
whileOn(distance, "left", reset);

@Mixin
@Priority("watch")
class Swing extends EntityInteraction {
    override attack() {
        super.attack();
        if (stats.on && this.target) attempts++;
        if (!(combo.on || distance.on || stats.on) || !this.target) return;
        playerId = this._instance.player.id;
        target = this.target.entity.entityId;
        reach = this.target.distance;
        sent = performance.now();
    }
}

@Mixin
@Priority("watch")
class Damage extends Received {
    override damageEvent(packet: PacketInDamageEvent) {
        super.damageEvent(packet);
        if (!(combo.on || distance.on || stats.on)) return;
        if (packet.entityId === playerId) hits = 0;
        const now = performance.now();
        if (target !== packet.entityId || now - sent > 1000) return;
        // Both name an entity by its number plus one. An arrow of the player has another source.
        if (packet.cause !== playerId + 1 || packet.source !== playerId + 1) return;
        target = -1;
        if (stats.on) landed++;
        if (combo.on) hits = now - confirmed < 3000 ? hits + 1 : 1;
        if (distance.on) lastHit = reach;
        confirmed = now;
    }
}
const streak = cached(n => n ? n + " Combo" : "No Combo");
const range = cached(n => n < 0 ? "" : (n / 100).toFixed(2) + " blocks");
readout(combo, { ax: .5, ay: .5, x: -13, y: -51 }, () => {
    if (hits && performance.now() - confirmed >= 3000) hits = 0;
    return streak(hits);
});
readout(distance, { ax: .5, ay: .5, x: 65, y: -51 }, () => {
    return range(Math.round(lastHit * 100));
});
