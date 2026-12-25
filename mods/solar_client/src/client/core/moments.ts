import type WebMC from "/js/mc/WebMC";
import { Mixin, Moments } from "webcraft";
import type { Feature } from "./feature";

type Run = (game: WebMC, partialTicks: number) => void;
type Moment = "joined" | "left" | "tick" | "frame";

/** Replaced when it changes and never edited, so a feature may switch itself off while its moment runs. */
const lists: Record<Moment, readonly Run[]> = { joined: [], left: [], tick: [], frame: [] };

/** Run something at a moment of the game. Returns a function that stops it. */
export function on(moment: Moment, run: Run) {
    lists[moment] = [...lists[moment], run];
    return () => { lists[moment] = lists[moment].filter(other => other !== run); };
}

/** The same, but only while the feature is on. A feature that is off costs nothing. */
export function whileOn(feature: Feature, moment: Moment, run: Run) {
    let stop: (() => void) | undefined;
    const follow = (enabled: boolean) => {
        stop?.();
        stop = enabled ? on(moment, run) : undefined;
    };
    follow(feature.on);
    feature.enabled.onChange(follow);
}

function play(moment: Moment, game: WebMC, partialTicks: number) {
    const list = lists[moment];
    for (let i = 0; i < list.length; i++) {
        try { list[i](game, partialTicks); } catch (error) {
            // One broken feature must not stop the others, or fail again in every frame.
            const broken = list[i];
            lists[moment] = lists[moment].filter(other => other !== broken);
            reportError(error);
        }
    }
}

/**
 * The only mixin of Moments in this mod. The mod system gives two overrides of one method the same name when both
 * are in the same mod, and then one calls itself for ever. So each method of the game is overridden in one file.
 */
@Mixin
class SolarMoments extends Moments {
    static override joined(game: WebMC) { super.joined(game); play("joined", game, 0); }
    static override left(game: WebMC) { super.left(game); play("left", game, 0); }
    static override tick(game: WebMC) { super.tick(game); play("tick", game, 0); }
    static override frame(game: WebMC, partialTicks: number) { super.frame(game, partialTicks); play("frame", game, partialTicks); }
}
