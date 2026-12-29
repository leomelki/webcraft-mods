import type { KeyBind, Setting } from "webcraft";

/** Pages hold settings, keys, other pages and what a mod builds itself. */
export const isKey = (entry: unknown): entry is KeyBind => typeof entry === "object" && "binding" in entry;
export const isSetting = (entry: unknown): entry is Setting<unknown> => typeof entry === "object" && "option" in entry;

/** The words next to a key. Those of the game depend on the language, those of a mod do not. */
export function labelOf({ definition: { label } }: KeyBind) {
    return typeof label === "function" ? label(undefined) : label;
}
/** Features come with a key that switches them. It waits for a player who wants one. */
export const UNBOUND = "Unbound";
export const bound = (key: KeyBind) => key.binding !== UNBOUND;
