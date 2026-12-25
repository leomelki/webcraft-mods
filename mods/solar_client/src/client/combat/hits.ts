import EntityInteraction from "/js/mc/client/interaction/EntityInteraction";
import PlayProtocol from "/js/mc/network/protocol/modern/PlayProtocol";
import PacketDataReader from "/js/mc/network/protocol/shared/PacketDataReader";
import { whileOn } from "../core/moments";
import { Mixin, Priority } from "webcraft";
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

// The normal decoder discards the damage source. Inspect only this event
// through a separate cursor, after the game has accepted the packet.
type Decoder = Parameters<PlayProtocol["bindMessage"]>[1];
@Mixin
@Priority("limit_arguments")
class Damage extends PlayProtocol {
    override bindMessage(name: string, decode: Decoder) {
        const original = decode;
        if (name === "damage_event") decode = reader => {
            if (!(combo.on || distance.on || stats.on)) return original(reader);
            const start = reader.index;
            const message = original(reader);
            if (message.kind !== "damage") return message;
            if (message.id === playerId) hits = 0;
            if (target !== message.id || performance.now() - sent > 1000) return message;
            const copy = new PacketDataReader(reader.view.buffer, reader.view.byteOffset + start, reader.index - start);
            copy.readVarint(); // victim
            copy.readVarint(); // damage type
            const cause = copy.readVarint() - 1, direct = copy.readVarint() - 1;
            if (cause === playerId && direct === playerId) {
                target = -1;
                const now = performance.now();
                if (stats.on) landed++;
                if (combo.on) hits = now - confirmed < 3000 ? hits + 1 : 1;
                if (distance.on) lastHit = reach;
                confirmed = now;
            }
            return message;
        };
        super.bindMessage(name, decode);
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
