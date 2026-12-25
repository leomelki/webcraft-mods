import type { HudNode, KeyBind } from "webcraft";
import { theme } from "../core/theme";
import { applyRoundedCorners } from "../core/readout";
import { widgetFor } from "../core/widget";
import { places } from "../world/places";
import { keyControl, type Page, settingControl, slider } from "./controls";
import { action } from "./look";
import { rounded } from "./options";
import { entriesOf, general, settingsTabs, type Topic } from "./topics";
import { waypointControls } from "./waypoints";

interface Actions {
    move(): void;
    refresh(): void;
    rebuild(): void;
}

/** The scrollable controls and footer for one selected topic. */
export function buildSettings(page: Page, topic: Topic, detail: HudNode, actions: Actions) {
    const { ui, brush, scroll } = page, { sizes, colors } = theme;
    const tabs = settingsTabs.includes(topic);
    const pad = sizes.padding, inner = Number(detail.layout.width) - pad * 2, height = Number(detail.layout.height);
    const description = topic.options.description ?? "";
    const sub = brush.words(description, { color: colors.faint, size: 7, x: 1, y: 3, wrap: true, width: page.width - 2 });
    const bottom = sub.prepareText(page.width - 2).height + 7;
    scroll.column.add(brush.group([
        sub,
        brush.draw(page.width, bottom + 12, () => {
            brush.rect(0, bottom, page.width, .6, colors.edge);
            brush.text(tabs ? topic.options.label.toUpperCase() : "OPTIONS", 0, bottom + 4, { size: 6, role: "title", color: colors.faint });
        })
    ], 0, 0, page.width, bottom + 12));
    const widget = widgetFor(topic.id);
    if (topic === places) waypointControls(page);
    if (widget) {
        // Use the layout editor's saved transform as the single source of truth.
        const scale = {
            get value() { return widget.place.scale; },
            get changed() { return widget.place.scale !== widget.home.scale; },
            set: (value: number) => {
                widget.move({ ...widget.place, scale: value });
                actions.refresh();
            },
            reset() { this.set(widget.home.scale); }
        };
        scroll.column.add(slider(page, scale, { label: "Scale", default: 1, min: .5, max: 3, step: .05, format: n => n.toFixed(2) }));
    }
    const entries = entriesOf(topic);
    for (const entry of entries) {
        const control = scroll.column.add("rebind" in entry ? keyControl(page, entry) : settingControl(page, entry));
        const showIf = "rebind" in entry ? undefined : entry.options.showIf;
        if (!showIf) continue;
        const check = () => {
            control.visible = showIf() !== false;
            scroll.by(0);
        };
        check();
        page.follow(check);
    }

    for (const actionEntry of topic.actions ?? []) scroll.column.add(action(ui, actionEntry.label, 0, 0, page.width, actionEntry.run));
    if (topic === general) {
        scroll.column.add(action(ui, "Apply Rounded Corners to All", 0, 0, page.width, () => {
            applyRoundedCorners(rounded.value);
        }));
    }
    const settings = topic.settings;
    const placed = !!widget, wide = placed ? (inner - 5) / 2 : inner, buttonY = height - sizes.control - 6;
    const bindings = entries.filter((entry): entry is KeyBind => "rebind" in entry);
    const reset = detail.add(action(ui, "Reset", pad, buttonY, wide, () => {
        for (const setting of settings) setting.reset();
        topic.enabled?.reset();
        if (widget && widget.place.scale !== widget.home.scale) widget.move({ ...widget.place, scale: widget.home.scale });
        for (const key of bindings) key.rebind(key.options.default);
        if (bindings.length) actions.rebuild(); else actions.refresh();
    }));
    const check = () => {
        reset.enabled = !!topic.enabled?.changed ||
            (!!widget && widget.place.scale !== widget.home.scale) ||
            settings.some(setting => setting.changed) || bindings.some(key => key.code !== key.options.default);
    };
    check();
    page.follow(check);
    if (placed) detail.add(action(ui, "Move", pad + 5 + wide, buttonY, wide, () => actions.move()));
}
