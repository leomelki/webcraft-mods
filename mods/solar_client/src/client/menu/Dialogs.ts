import { keys } from "/js/mc/mods/Registry";
import type { HudNode, HudTools } from "webcraft";
import { theme } from "../core/theme";
import { widgetFor } from "../core/widget";
import { Brush } from "./Brush";
import { Field } from "./Field";
import { action, faded, hovered, usable } from "./look";
import { Entrance } from "./motion";
import { deleteProfile, favorites, MAX_PROFILES, nameProfile, profiles, switchProfile } from "./profiles";
import { Scroll } from "./Scroll";
import type { Sort, Topic } from "./topics";

/** Modals share a panel-sized pointer shield and own keyboard capture until dismissed. */
export class Dialogs {
    popup?: HudNode;
    private _take?: (code?: string) => void;
    private readonly brush: Brush;

    constructor(private readonly ui: HudTools, private readonly panel: HudNode, private readonly refresh: () => void) {
        this.brush = Brush.of(ui);
    }

    key(event: KeyboardEvent) {
        if (!event.repeat && this._take) {
            const take = this._take;
            this._take = undefined;
            take(event.code);
        }
    }

    back() {
        if (!this._take) return this._dismiss();
        this._take();
        this._take = undefined;
    }

    sort(current: Sort, select: (sort: Sort) => void) {
        const { ui } = this;
        const { box, width } = this._dialog("Sort Mods", 125);
        (["Default", "A-Z", "Enabled", "Favorites"] as const).forEach((choice, i) => {
            box.add(action(ui, choice === current ? "• " + choice : choice, 10, 26 + i * 23, width - 20, () => {
                this._dismiss();
                select(choice);
            }));
        });
    }

    /** Block clicks through the small dialogs but keep the list and scroll position intact. */
    private _dialog(title: string, height: number) {
        this._dismiss();
        const { brush, panel, ui } = this, { colors } = theme;
        const w = Number(panel.layout.width), h = Number(panel.layout.height), width = Math.min(196, w - 12);
        const shade = this.popup = panel.add(brush.group([], 0, 0, w, h));
        shade.add(brush.draw(w, h, () => brush.round(0, 0, w, h, 4, [0, 0, 0, .56])));
        usable(ui, shade, { click: () => this._dismiss() });
        const box = shade.add(brush.group([], Math.round((w - width) / 2), Math.round((h - height) / 2), width, height));
        box.onPointer = () => {};
        box.add(brush.draw(width, height, () => {
            brush.round(0, 0, width, height, 4, [.085,.085,.095,.99]);
            brush.ring(0, 0, width, height, 4, colors.edge);
            brush.text(brush.fit(title.toUpperCase(), width - 32, 9, "title"), 9, 8, { role: "title", size: 9 });
        }));
        const close = box.add(brush.draw(20, 20, () => brush.cross(10, 10, 3, colors.faint), width - 23, 2));
        usable(ui, close, { click: () => this._dismiss() });
        new Entrance(ui.hud.scene, box).play(theme.motion.page, 0, 4);
        return { box, width };
    }

    private _dismiss() {
        this._take?.();
        this._take = undefined;
        this.popup?.dispose();
        this.popup = undefined;
    }

    private _profileDialog(index?: number) {
        const { brush, ui } = this, { colors } = theme;
        const existing = profiles.profiles[index];
        const { box, width } = this._dialog(existing ? "Edit profile" : "Save as new profile", 94);
        let error = "";
        const status = box.add(brush.draw(width, 10, () => {
            brush.text(error, 10, 1, { size: 7, color: colors.faint });
        }, 0, 48));
        const save = () => {
            if (nameProfile(field.value, index)) this.refresh();
            else { error = "Choose a unique, non-empty name."; status.redraw(); }
        };
        const field = new Field(ui, width - 20, { label: "Profile name", value: existing?.name ?? "", hint: "Profile name", maxLength: 24,
            onEnd: (_, enter) => { if (enter) save(); } });
        field.node.setLayout({ x: 10, y: 26 });
        box.add(field.node);
        const remove = !!existing && index > 0;
        box.add(action(ui, "Save", 10, 66, remove ? width / 2 - 13 : width - 20, save));
        if (remove) box.add(action(ui, "Delete", width / 2 + 3, 66, width / 2 - 13, () => {
            const confirm = this._dialog("Delete profile?", 62);
            confirm.box.add(action(ui, "Delete " + existing.name, 10, 30, width - 20, () => {
                deleteProfile(index);
                this.refresh();
            }));
        }));
        field.begin();
        if (existing) field.input.element.select();
    }

    profileRail(width: number, head: number, height: number, selected: () => void) {
        const { brush, ui, panel } = this, { colors } = theme;
        const list = new Scroll(ui, 1, head + 9, width - 1, height - head - 68);
        panel.add(list.node);
        profiles.profiles.forEach((profile, index) => {
            const w = list.inner;
            const row = list.column.add(brush.draw(w, 16, () => {
                const current = profiles.active === index;
                brush.rect(0, 0, w, 16, current ? colors.chosen : colors.rail);
                if (over.value) brush.rect(0, 0, w, 16, faded(colors.hover, over.value));
                if (current) brush.rect(0, 1, 1.5, 14, colors.accentDeep);
                brush.ring(0, 0, w, 16, 0, colors.edge, .6);
                brush.text(brush.fit(profile.name, w - 25, 7, "title"), 7, 4.5, { role: "title", size: 7, color: current ? colors.text : colors.faint });
                brush.symbol("M4 16l12-12 4 4-12 12H4zM13 7l4 4", w - 12, 4, 8, colors.faint);
            }));
            const over = hovered(ui, row);
            usable(ui, row, { scroll: list, hover: over.set, click: x => {
                if (x >= w - 16) this._profileDialog(index);
                else if (index !== profiles.active) {
                    switchProfile(index);
                    selected();
                    this.refresh();
                }
            } });
        });
        list.show(profiles.active * 16, (profiles.active + 1) * 16);
        const save = panel.add(action(ui, "Save as new profile", 8, height - 13 - theme.sizes.control * 2, width - 16, () => this._profileDialog()));
        save.enabled = profiles.profiles.length < MAX_PROFILES;
        return list;
    }

    gear(topic: Topic, pin: (id: string) => void) {
        const { brush, ui } = this, { colors } = theme;
        const widget = widgetFor(topic.id), binding = topic.toggle;
        const { box, width } = this._dialog(topic.options.label, widget ? 135 : 110);
        let waiting = false;
        const key = box.add(brush.draw(width - 20, 21, () => {
            brush.round(0, 0, width - 20, 21, 3, colors.field);
            brush.text("Toggle Keybind", 6, 6);
            const conflict = binding && binding.code !== binding.options.default && keys.some(k => k !== binding && k.code === binding.code);
            const value = waiting ? "Press a key" : binding?.label || "Unbound";
            const warning = conflict && !waiting;
            brush.text(brush.fit(value, width - 40 - brush.measure("Toggle Keybind")), width - 26, 6,
                { align: "right", color: warning ? [1,.58,.58,1] : colors.accent });
            if (waiting) brush.ring(0, 0, width - 20, 21, 3, colors.accent);
            const hint = waiting ? "Esc cancels · Delete clears" : warning ? "Another action uses this key." : "Click to bind · Right-click to clear";
            brush.text(brush.fit(hint, width - 22, 7), 1, 24, { size: 7, color: colors.faint });
        }, 10, 26));
        key.onPointer = event => {
            if (!binding || event.type !== "down") return;
            waiting = event.button !== 2;
            if (!waiting) binding.rebind(binding.options.default);
            this._take = waiting ? code => {
                if (code) binding.rebind(code === "Delete" || code === "Backspace" ? binding.options.default : code);
                waiting = false;
                key.redraw();
            } : undefined;
            key.redraw();
        };
        box.add(action(ui, favorites.value.includes(topic.id) ? "Remove Favorite" : "Add Favorite", 10, 62, width - 20, () => {
            this._dismiss();
            pin(topic.id);
        }));
        box.add(action(ui, "Reset to Defaults", 10, 84, width - 20, () => {
            for (const entry of topic.settings) entry.reset();
            topic.enabled?.reset();
            if (binding) binding.rebind(binding.options.default);
            this._dismiss();
        }));
        if (widget) box.add(action(ui, "Reset Position", 10, 106, width - 20, () => { widget.reset(); this._dismiss(); }));
    }
}
