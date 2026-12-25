import type SessionLocalPlayer from "/js/mc/entities/player/modern/LocalPlayer";
import { whileOn } from "../core/moments";
import { feature } from "../core/feature";
import { readout } from "../core/readout";
import { cached, elapsed } from "../hud/format";
import { cooldownTimers } from "../hud/timers";
import "./keys";
import "./hits";

const attack = feature("attack");
const power = cached(n => "Attack  " + n + "%");
readout(attack, { ax: .5, ay: .5, x: 0, y: -25 }, game => power(Math.floor(game.player.combat.getStrength(0) * 100)));

const items = feature("cooldowns");
cooldownTimers(items, (game, add) => {
    const cooldowns = (game.player as SessionLocalPlayer).itemCooldowns;
    for (const [name, entry] of cooldowns._entries) {
        const remaining = entry.end - cooldowns._ticks;
        if (remaining > 0) add(name, remaining, entry.end - entry.start);
    }
});

const watch = feature("stopwatch");
let started = 0;
export let stopped = 0;
function reset() { started = stopped = 0; }
watch.enabled.onChange(reset);
whileOn(watch, "left", reset);
watch.page.key("stopwatch_key", { default: "KeyJ", label: "Stopwatch · start, stop, clear", onPress(game) {
    if (!watch.on || game.currentMenu) return;
    if (started) { stopped = performance.now() - started; started = 0; }
    else if (stopped) reset();
    else started = performance.now();
} });
let text = "", previous = -1, state = "";
readout(watch, { ax: .5, ay: 0, x: 0, y: 1 }, () => {
    const next = started ? "Run" : stopped ? "Held" : "Timer";
    const tenths = Math.floor((started ? performance.now() - started : stopped) / 100);
    if (next !== state || previous !== tenths) {
        state = next;
        previous = tenths;
        text = next + "  " + elapsed(Math.floor(tenths / 10)) + "." + tenths % 10;
    }
    return text;
});
