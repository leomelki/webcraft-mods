import { Mixin, Moments } from "webcraft";
import type { GameSession, GUI } from "webcraft/game";
import type { Feature } from "./feature";

type Run = (game: GameSession, partialTicks: number) => void;
type Moment = "joined" | "left" | "tick" | "frame" | "menu";

/** Replaced when it changes and never edited, so a feature may switch itself off while its moment runs. */
const lists: Record<Moment, readonly Run[]> = { joined: [], left: [], tick: [], frame: [], menu: [] };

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

function play(moment: Moment, game: GameSession, partialTicks: number) {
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

@Mixin
class SolarMoments extends Moments {
    static override joined(game: GameSession) { super.joined(game); play("joined", game, 0); }
    static override left(game: GameSession) { super.left(game); play("left", game, 0); }
    static override tick(game: GameSession) { super.tick(game); play("tick", game, 0); }
    static override menu(game: GameSession, menu: GUI | undefined) { super.menu(game, menu); play("menu", game, 0); }
    static override frame(game: GameSession, partialTicks: number) { super.frame(game, partialTicks); play("frame", game, partialTicks); }
}
