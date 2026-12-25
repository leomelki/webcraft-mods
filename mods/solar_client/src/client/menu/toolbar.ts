import type { HudTools } from "webcraft";
import { theme } from "../core/theme";
import { Brush } from "./Brush";
import type { Rect } from "./geometry";
import { faded, hovered, usable } from "./look";

export const TAB_FONT_SIZE = 6.6;
const NEW_COLOR = [.42, .68, .04, 1] as const;

interface TabOptions extends Rect {
    label: string;
    selected?: () => boolean;
    click(): void;
    style?: "filter" | "new" | "close";
}

export function toolbarButton(ui: HudTools, options: TabOptions) {
    const { x, y, width, height, style, selected, click } = options;
    const brush = Brush.of(ui), { colors } = theme;
    const label = brush.fit(options.label, width - 5, TAB_FONT_SIZE, "title");
    const node = brush.draw(width, height, () => {
        const active = selected?.() ?? false;
        const tint = style === "new" ? NEW_COLOR : colors.accentDeep;
        const background = style === "filter" || style === "new"
            ? faded(tint, active ? .95 : .53)
            : active ? colors.chosen : colors.button;
        brush.round(0, 0, width, height, 2.5, background);
        if (over.value) brush.round(0, 0, width, height, 2.5, faded(colors.hover, over.value));
        brush.ring(0, 0, width, height, 2.5, active ? colors.edge : faded(colors.edge, .55));
        if (style === "close") brush.cross(width / 2, height / 2, 3, colors.text);
        else brush.text(label, width / 2, (height - TAB_FONT_SIZE) / 2, {
            role: "title", align: "center", size: TAB_FONT_SIZE, color: active || over.value ? colors.text : colors.faint
        });
    }, x, y);
    const over = hovered(ui, node);
    return usable(ui, node, { hover: over.set, click });
}

interface Tools {
    rows(): boolean;
    sorted(): boolean;
    toggleView(): void;
    sort(): void;
    hint(text: string): void;
}

/** The two tools use the same split for their hover highlight, tooltip and click. */
export function viewTools(ui: HudTools, x: number, y: number, actions: Tools) {
    const brush = Brush.of(ui), { colors } = theme;
    let hot: "view" | "sort" | undefined;
    const toolAt = (at: number) => at < 16 ? "view" : "sort";
    const node = brush.draw(32, 16, () => {
        if (hot) brush.round(hot === "view" ? 0 : 16, 0, 15, 16, 2, colors.chosen);
        const color = hot === "view" ? colors.text : colors.faint;
        if (actions.rows()) {
            for (let i = 0; i < 3; i++) brush.round(1, i * 4 + 3, 10, 2.5, 1, color);
        } else {
            for (let i = 0; i < 9; i++) brush.round((i % 3) * 4 + 1, Math.floor(i / 3) * 4 + 3, 2.5, 2.5, 1, color);
        }
        const arrow = hot === "sort" ? colors.text : actions.sorted() ? colors.accent : colors.faint;
        brush.symbol("M6 3v18m-4-4 4 4 4-4m8 4V3m-4 4 4-4 4 4", 16, 1, 14, arrow);
    }, x, y);
    return usable(ui, node, {
        hover(over, at) {
            const next = over ? toolAt(at) : undefined;
            if (next === hot) return;
            hot = next;
            node.redraw();
            const view = actions.rows() ? "Grid view" : "List view";
            actions.hint(hot === "view" ? view : hot ? "Sort mods" : "");
        },
        click(at) {
            actions.hint("");
            if (toolAt(at) === "view") actions.toggleView();
            else actions.sort();
        }
    });
}
