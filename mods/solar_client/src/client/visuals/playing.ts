import type { GameSession } from "webcraft/game";
import { on } from "../core/moments";

/** The game while a world is open. A changed setting uses it to renew what was built with the old one. */
export let playing: GameSession | undefined;
on("joined", game => { playing = game; });
on("left", () => { playing = undefined; });
