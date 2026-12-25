import type { HudNode, HudTools } from "webcraft";
import { theme } from "../core/theme";
import type { Brush } from "./Brush";
import { between, drawSwitch, faded, hovered, usable } from "./look";
import { Glide } from "./motion";
import { favorites } from "./profiles";
import type { Scroll } from "./Scroll";
import { cog, star, symbol } from "./symbols";
import { type Sort, type Topic } from "./topics";

export interface Card { readonly node: HudNode; update(): void }

interface CardView {
    ui: HudTools;
    brush: Brush;
    list: Scroll;
    rows: boolean;
    sort: Sort;
    query: string;
    selected(topic: Topic): boolean;
    choose(topic: Topic): void;
    pin(id: string): void;
    gear(topic: Topic): void;
    toggle(topic: Topic): void;
}

export function buildCards(view: CardView, shown: readonly Topic[]) {
    const { ui, list, brush, rows, sort, query } = view;
    const { sizes, colors } = theme;
    const { column, inner } = list;
    let columns: number, row: number, cards: Card[];
    while (column.children.length) column.children[0].dispose();
    if (!rows) {
        columns = Math.max(1, Math.floor((inner + sizes.cardGap) / (sizes.cardWidth + sizes.cardGap)));
        const cardHeight = Math.min(sizes.cardHeight, Math.max(80, Math.floor((list.height - sizes.cardGap) / 2)));
        row = cardHeight + sizes.cardGap;
        const width = (inner - sizes.cardGap * (columns - 1)) / columns, lines = Math.ceil(shown.length / columns);
        const grid = column.add(ui.group([], { layout: { width: inner, height: Math.max(0, lines * row - sizes.cardGap) } }));
        cards = shown.map((topic, i) => {
            const left = (i % columns) * (width + sizes.cardGap);
            const x = brush.snap(left), w = brush.snap(left + width) - x;
            const card = modCard(view, topic, w, cardHeight);
            card.node.setLayout({ x, y: Math.floor(i / columns) * row });
            grid.add(card.node);
            return card;
        });
    } else {
        // A narrow list has no room for descriptions. The page shows them.
        const height = inner < 165 ? sizes.rowSmall : sizes.row;
        columns = 1;
        row = height + sizes.rowGap;
        cards = shown.map(topic => {
            const card = rowCard(view, topic, inner, height);
            column.add(card.node);
            return card;
        });
    }
    if (!shown.length) {
        const message = query ? "No matching mods" : sort === "Favorites" ? "No favorites yet" : "No mods in this view";
        const help = query ? "Try a mod name or setting." : sort === "Favorites" ? "Select All and star a mod to pin it here." : "Select All to reset the filters.";
        const center = list.height / 2;
        column.add(brush.draw(inner, list.height, () => {
            if (sort === "Favorites" && !query) brush.symbol(star, inner / 2 - 9, center - 25, 18, colors.faint);
            else brush.symbol("M16 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M14 14l8 8", inner / 2 - 9, center - 25, 18, colors.faint);
            brush.text(message, inner / 2, center, { align: "center", size: 10, role: "title" });
            brush.text(brush.fit(help, inner - 8), inner / 2, center + 15, { align: "center", color: colors.faint });
        }));
    }
    list.to(0, false);
    return { columns, row, cards };
}

function modCard(view: CardView, topic: Topic, width: number, height: number): Card {
    const { brush, ui } = view, { colors, shape } = theme, { enabled, id } = topic;
    const bar = Math.min(20, Math.round(height * .19)), options = height - (enabled ? 2 : 1) * bar;
    const radius = Math.min(shape.rowRadius, bar / 2), mid = width / 2;
    let hot: "pin" | "options" | "gear" | "switch" | undefined;
    const part = (x: number, y: number) => x < 18 && y < 18 ? "pin" : enabled && y >= height - bar ? "switch"
        : enabled && x >= width - bar && y >= options ? "gear" : "options";
    const node = brush.draw(width, height, () => {
        const pinned = favorites.value.includes(id);
        brush.round(0, 0, width, height, radius, colors.raised);
        if (hover.value) brush.round(0, 0, width, height, radius, faded(colors.hover, hover.value));
        const size = Math.min(27, options * .44) + hover.value * 2, label = topic.options.label;
        if (id === "inspect") brush.text("WAILA", mid, options / 2 - 14, { align: "center", size: 10, role: "title" });
        else symbol(brush, id, mid - size / 2, Math.max(1, (options - 16 - size) / 2), size);
        brush.symbol(star, 4, 4, 10, pinned || hot === "pin" ? [1,.85,.3,1] : faded(colors.faint, .34 + hover.value * .66), pinned);
        const font = Math.max(7, Math.min(11, Math.floor((width - 12) * 10 / Math.max(1, brush.measure(label, 10)))));
        brush.text(brush.fit(label, width - 10, font), mid, options - font - 6, { size: font, align: "center", color: hover.value ? colors.text : colors.faint });
        brush.rect(0, options, width, bar, colors.button);
        if (hot === "gear") brush.rect(width - bar, options, bar, bar, colors.chosen);
        if (hot === "options") brush.rect(0, options, width - bar, bar, colors.hover);
        brush.rect(0, options, width, 1, colors.edge);
        brush.rect(width - bar, options, 1, bar, colors.edge);
        brush.symbol(cog, width - bar / 2 - 5, options + bar / 2 - 5, 10);
        const style = { role: "title", size: 7, align: "center" } as const;
        brush.text("O P T I O N S", (width - bar) / 2, options + (bar - 7) / 2, style);
        if (enabled) {
            const color = between(colors.switchOff, colors.switchOn, turn.value);
            brush.footer(0, height - bar, width, bar, radius, color);
            if (hot === "switch") brush.footer(0, height - bar, width, bar, radius, colors.hover);
            brush.rect(0, height - bar, width, 1, colors.edge);
            brush.text(enabled.value ? "E N A B L E D" : "D I S A B L E D", mid, height - (bar + 7) / 2, style);
        }
        brush.ring(0, 0, width, height, radius, selected ? colors.accent : hot ? faded(colors.text, .4) : colors.edge);
    });
    const hover = hovered(ui, node);
    const turn = new Glide(ui.hud.scene, node, Number(enabled?.value ?? false), () => node.redraw());
    usable(ui, node, { scroll: view.list, hover: (over, x, y) => {
        hover.set(over);
        const next = over ? part(x, y) : undefined;
        if (hot !== next) { hot = next; node.redraw(); }
    }, click: (x, y) => {
        const target = part(x, y);
        if (target === "pin") view.pin(id);
        else if (target === "gear") view.gear(topic);
        else if (target === "switch") {
            view.toggle(topic);
        } else view.choose(topic);
    } });
    let selected = view.selected(topic);
    return {
        node,
        update() {
            turn.to(Number(enabled?.value ?? false), theme.motion.switch);
            const next = view.selected(topic);
            if (selected !== next) {
                selected = next;
                node.redraw();
            }
        }
    };
}

/** The compact list shares its icons and selection state with the grid. */
function rowCard(view: CardView, topic: Topic, width: number, height: number): Card {
    const { brush, ui } = view, { sizes, fonts, colors, shape } = theme, { enabled, options: { label, description } } = topic;
    const pad = sizes.padding, { switchWidth: switchWidth, switchHeight: switchHeight } = sizes, room = enabled ? switchWidth + 6 : 0;
    const size = Math.min(sizes.icon, height - 6), from = pad + size + 6;
    const full = height > fonts.textSize + fonts.smallSize + 7, lines = fonts.textSize + (full ? fonts.smallSize + 4 : 0);
    const switchX = width - pad - switchWidth, switchY = brush.snap((height - switchHeight) / 2), radius = shape.rowRadius;
    const isChosen = () => view.selected(topic);
    const node = brush.draw(width, height, () => {
        const over = pointer.value * (1 - pick.value), chosen = pick.value;
        if (over) brush.round(0, 0, width, height, radius, faded(colors.hover, over));
        if (chosen) {
            brush.round(0, 0, width, height, radius, faded(colors.chosen, chosen));
            brush.round(0, height / 2 - 6 * chosen, 2, 12 * chosen, 1, faded(colors.accentDeep, chosen));
        }
        symbol(brush, topic.id, pad, (height - size) / 2, size);
        const y = brush.snap((height - lines) / 2);
        const roomForText = width - from - pad - room;
        brush.text(brush.fit(label, roomForText), from, y);
        if (full && description) brush.text(brush.fit(description, roomForText, fonts.smallSize), from, y + fonts.textSize + 4, { size: fonts.smallSize, color: colors.faint });
        if (enabled) drawSwitch(brush, switchX, switchY, turn.value);
    });
    const { scene } = ui.hud, paint = () => node.redraw();
    const turn = new Glide(scene, node, Number(enabled?.value ?? false), paint), pick = new Glide(scene, node, Number(isChosen()), paint), pointer = hovered(ui, node);
    usable(ui, node, {
        scroll: view.list,
        hover: pointer.set,
        click: x => {
            if (enabled && x > switchX - 4) view.toggle(topic);
            else view.choose(topic);
        }
    });
    return {
        node,
        update() {
            turn.to(Number(enabled?.value ?? false), theme.motion.switch);
            pick.to(Number(isChosen()), theme.motion.hover);
        }
    };
}
