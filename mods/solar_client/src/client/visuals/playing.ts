import type WebMC from "/js/mc/WebMC";
import { on } from "../core/moments";

/** The game while a world is open. A changed setting uses it to renew what was built with the old one. */
export let playing: WebMC | undefined;
on("joined", game => { playing = game; });
on("left", () => { playing = undefined; });
