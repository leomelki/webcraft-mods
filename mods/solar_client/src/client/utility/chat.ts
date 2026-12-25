import type WebMC from "/js/mc/WebMC";
import ChatHistory, { CHAT_HISTORY_LIMIT, type ChatMessage, type ChatTextRun } from "/js/mc/client/chat/ChatHistory";
import HudChat from "/js/mc/renderer/overlay/HudChat";
import type { HudPlacedGlyph } from "/js/mc/renderer/hud/HudFont";
import { mask, alias } from "./alias";
import { Local, Mixin, WrapValue } from "webcraft";
import { feature } from "../core/feature";
import { ACCENT } from "../core/theme";

export const chat = feature("chat");
const stamps = chat.setting("time", { label: "Local timestamps", default: true });
const join = chat.setting("join", { label: "Group consecutive repeats", default: true });
const longer = chat.setting("longer", { label: "Keep up to 500 messages", default: true });
export { mask } from "./alias";
let session: WebMC | undefined, stop: (() => void) | undefined;
const overflow: ChatMessage[] = [];
let folded = new WeakSet<ChatMessage>();
let counts = new WeakMap<ChatMessage, number>();
let visible = new WeakMap<ChatMessage, ChatMessage>();
type Lines = readonly { message: ChatMessage; glyphs: readonly HudPlacedGlyph[]; y: number }[];
const blank: Lines = [];
const clock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const times = new WeakMap<ChatMessage, string>();

// Format a copy. Signed deletion and commands still see the game's original message.
function present(message: ChatMessage, previous?: ChatMessage) {
    let count = 1;
    if (chat.on && join.value && previous && JSON.stringify(previous.runs) === JSON.stringify(message.runs)) {
        count += counts.get(previous) ?? 1;
        counts.set(message, count);
        folded.add(visible.get(previous) ?? previous);
    }
    const runs: ChatTextRun[] = [];
    const stamp = times.get(message);
    if (chat.on && stamps.value && stamp) runs.push({ text: stamp + "  ", color: ACCENT });
    const name = mask.on && session.player.name;
    for (const run of message.runs) {
        runs.push(name && run.text.includes(name) ? { ...run, text: run.text.replaceAll(name, () => alias.value || "Sunbeam") } : run);
    }
    if (count > 1) runs.push({ text: "  x" + count, color: ACCENT });
    visible.set(message, { tick: message.tick, runs });
}

// A setting change or server deletion can split a group. Rebuild only on those events.
function refresh() {
    if (!session || !(chat.on || mask.on)) return;
    folded = new WeakSet();
    counts = new WeakMap();
    visible = new WeakMap();
    const history = session.chat.history;
    for (let i = history.count - 1; i >= 0; i--) present(history.newest(i), history.newest(i + 1));
}
function setup() {
    stop?.();
    stop = undefined;
    if (!chat.on || !session) overflow.length = 0;
    if (!session || !(chat.on || mask.on)) return;
    refresh();
    const history = session.chat.history;
    stop = history.listen(event => {
        if (event.type === "clear") overflow.length = 0;
        if (event.type === "replace") refresh();
        if (event.type !== "message") return;
        const { message, evicted } = event;
        if (chat.on && longer.value && evicted) {
            overflow.push(evicted);
            if (overflow.length > 500 - CHAT_HISTORY_LIMIT) overflow.shift();
        }
        if (chat.on && stamps.value) times.set(message, clock.format(Date.now()));
        present(message, history.newest(1));
    });
}
export function connectChat(game: WebMC | undefined) {
    session = game;
    overflow.length = 0;
    setup();
}
chat.enabled.onChange(setup);
mask.enabled.onChange(setup);
alias.onChange(refresh);
stamps.onChange(refresh);
join.onChange(refresh);
longer.onChange(() => { overflow.length = 0; });

@Mixin
class ExtraMessages extends ChatHistory {
    override get count() {
        return super.count + (this === session?.chat.history ? overflow.length : 0);
    }
    override newest(index: number) {
        const message = super.newest(index);
        if (message || this !== session?.chat.history || !overflow.length || index < CHAT_HISTORY_LIMIT) return message;
        return overflow[overflow.length - 1 - (index - CHAT_HISTORY_LIMIT)];
    }
}

@Mixin
class ChatLines extends HudChat {
    @WrapValue(HudChat, "_collectLines", "limit =")
    solar_client_limit(original: () => number) {
        const limit = original();
        return chat.on && longer.value && limit === CHAT_HISTORY_LIMIT ? 500 : limit;
    }
    @WrapValue(HudChat, "_collectLines", "message =")
    solar_client_display(original: () => ChatMessage) {
        const message = original();
        return chat.on || mask.on ? visible.get(message) ?? message : message;
    }
    @WrapValue(HudChat, "_collectLines", "lines =")
    solar_client_fold(original: () => Lines, @Local message: ChatMessage) {
        const lines = original();
        return chat.on && join.value && folded.has(message) ? blank : lines;
    }
}
