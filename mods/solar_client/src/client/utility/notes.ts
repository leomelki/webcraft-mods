import type { HudText } from "webcraft";
import { Widget } from "../core/widget";
import { ACCENT, HUD_BACKGROUND } from "../core/theme";
import { feature } from "../core/feature";

export const notes = feature("notes");
const lines = [1,2,3].map(i => notes.setting("line" + i, { label: "Line " + i, default: "", maxLength: 32 }));
let pinned: HudText;
function refreshNotes() {
    if (!notes.on || !pinned?.parent || pinned.disposed) return;
    const text = lines.map(s => s.value.trim()).filter(Boolean).join("\n");
    const node = pinned.parent;
    node.opacity = text ? 1 : 0;
    pinned.text = text;
    const size = pinned.prepareText();
    const layout = { width: size.width + 10, height: size.height + 7 };
    node.children[0].setLayout(layout);
    node.setLayout(layout);
}
new Widget(notes, { ax: .5, ay: 0, x: 0, y: 200, scale: 1 }, ui => {
    pinned = ui.text("", { size: 8, color: ACCENT, layout: { x: 5, y: 3 } });
    const node = ui.group([ui.panel(HUD_BACKGROUND), pinned]);
    refreshNotes();
    return node;
}, {});
for (const line of lines) line.onChange(refreshNotes);
notes.enabled.onChange(refreshNotes);
