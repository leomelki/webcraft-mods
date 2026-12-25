import HudViewport from "/js/mc/renderer/hud/HudViewport";
import { settingChanges } from "/js/mc/mods/Registry";
import type { HudDrawing, HudNode, HudTools } from "webcraft";
import { places } from "../world/places";
import { general, groups, settingsTabs, shownTopics, type Filter, type Group, type Sort, type Topic } from "./topics";
import { theme } from "../core/theme";
import { widgetFor } from "../core/widget";
import type { Page } from "./controls";
import { Field } from "./Field";
import { menuGeometry, type Rect } from "./geometry";
import { settingsHeader } from "./settingsHeader";
import { buildSettings } from "./settings";
import { LayoutEditor } from "./LayoutEditor";
import { action, drawPanel, typing } from "./look";
import { Entrance } from "./motion";
import { Dialogs } from "./Dialogs";
import { favorites } from "./profiles";
import { menuPage } from "./options";
import { buildCards, type Card } from "./cards";
import { brand, wordmark, wordmarkWidth } from "./symbols";
import { TAB_FONT_SIZE, toolbarButton, viewTools } from "./toolbar";
import { Scroll } from "./Scroll";
import { SolarScreen } from "./SolarScreen";

export class SolarMenu extends SolarScreen {
    protected readonly shade = theme.colors.dim;
    /** The whole menu, without the shade behind it. */
    panel: HudNode;
    search: Field;
    list: Scroll;
    page?: Scroll;
    /** The features in the list now, and the widgets that show them. */
    shown: Topic[] = [];
    /** How many of them lie beside each other. */
    columns = 1;
    /** The height from one line of the list to the next. */
    row = 0;
    private _group: Group = "hud";
    private _topic?: Topic;
    private _direct?: Topic;
    private _filter?: Filter = "All";
    private _sort: Sort = "Default";
    private _rows = false;
    dialogs: Dialogs;
    private _profiles?: Scroll;
    private _filters: HudDrawing[] = [];
    private _searchX = 0;
    private _searchY = 0;
    private _query = "";
    private _listAt = 0;
    private _pageAt = 0;
    private _reading = false;
    /** The player uses the arrow keys, so the list shows where they are even when no page is open. */
    private _keyed = false;
    private _ui: HudTools;
    private _detail?: HudNode;
    private _detailBox: Rect;
    private _cards: Card[] = [];
    private _tabs: HudDrawing[] = [];
    private _listEntrance: Entrance;
    private _follow: (() => void)[] = [];
    private _take?: (code?: string) => void;
    private _hint?: HudNode;

    get topic() { return this._topic; }
    /** The widget of each feature in `shown`. */
    get items() { return this._cards.map(card => card.node); }

    protected draw(ui: HudTools, stage: HudNode) {
        const { brush } = this, { scene } = ui.hud;
        const { sizes } = theme;
        const geometry = menuGeometry(scene.width, scene.height);
        const { scale, width, height, head, side, list } = geometry;
        brush.textScale = scale;
        this._ui = ui;
        this._hint = undefined;
        this._filters = [];
        this._detailBox = geometry.detail;
        const panel = this.panel = stage.add(ui.group([brush.draw(width, height, () => drawPanel(brush, width, height))], {
            layout: {
                width, height, scale,
                x: brush.snap(geometry.x), y: brush.snap(geometry.y)
            }
        }));

        this.dialogs = new Dialogs(ui, panel, () => this.rebuild());
        this._navigation(ui, width, height, side, head);
        const at = this._listAt;
        this.list = new Scroll(ui, list.x, list.y, list.width, list.height, sizes.rowGap, now => { this._listAt = now; });
        panel.add(this.list.node);
        this._listEntrance = new Entrance(scene, this.list.node);
        this._find();
        this.list.to(at, false);
        // A menu that opens on a feature further down shows where it is.
        const chosen = this.shown.indexOf(this._topic), row = Math.floor(chosen / this.columns) * this.row;
        if (!at && chosen >= 0 && this._reading) {
            this.list.show(row, row + this.row);
            this.list.to(this.list.at, false);
        }
    }
    protected override entered(fresh: boolean) {
        if (fresh) new Entrance(this._ui.hud.scene, this.panel).play(theme.motion.open, 0, 7);
    }

    private _search(ui: HudTools, room: number, end: number, y: number) {
        const panel = this.panel;
        let result = -1;
        this.search = new Field(ui, room, {
            label: "Search features", value: this._query, hint: "Search...", search: true, maxLength: 40,
            onInput: text => {
                result = -1;
                this._keyed = false;
                this._query = text.trim();
                // The page would lie where the results have to be.
                this._reading = false;
                this._listAt = 0;
                this._find();
            },
            navigate: step => {
                if (!this.list.node.visible || !this.shown.length) return;
                result = result < 0 ? (step > 0 ? 0 : this.shown.length - 1)
                    : Math.min(this.shown.length - 1, Math.max(0, result + step));
                this._keyed = true;
                this._topic = this.shown[result];
                const top = Math.floor(result / this.columns) * this.row;
                this.list.show(top, top + this.row);
                this._paint();
            },
            onEnd: (_text, enter) => {
                if (enter && this.shown.length) this.choose(this.shown[result] ?? this.shown[0]);
                result = -1;
            }
        });
        this._searchX = end - room;
        this._searchY = y;
        this.search.node.setLayout({ x: this._searchX, y });
        panel.add(this.search.node);
    }

    private _pin(id: string) {
        const i = favorites.value.indexOf(id);
        if (i < 0) favorites.value.push(id); else favorites.value.splice(i, 1);
        favorites.save();
        this._find();
    }

    /** Card view uses the profile sidebar, top-level tabs and a filter row. */
    private _navigation(ui: HudTools, width: number, height: number, side: number, head: number) {
        const { brush, panel } = this, { colors, sizes } = theme;
        this._tabs = [];
        const start = Math.max(126, width / 2 - 100);
        panel.add(brush.draw(width, head, () => {
            brush.round(1, 1, width - 2, head, 3, colors.rail);
            brush.rect(1, head, width - 2, .5, colors.edge);
            brand(brush, 9, head / 2 - 9, 18);
            const size = width >= 470 ? 12 : 10;
            if (wordmarkWidth(brush, size) <= start - 38) wordmark(brush, 31, (head - size) / 2, size);
            brush.round(1, head + 1, side - 1, height - head - 2, 3, colors.rail);
        }));
        const filter = (value: Filter) => {
            this._keyed = false;
            this._filter = value;
            if (value === "All" && this._sort !== "A-Z") this._sort = "Default";
            this._listAt = 0;
            this._query = this.search.value = "";
            this._reading = false;
            this._find();
        };
        const y = brush.snap((head - 16) / 2);
        const tab = (label: string, x: number, width: number, click: () => void, selected: () => boolean) => {
            this._tabs.push(panel.add(toolbarButton(ui, { label, x, y, width, height: 16, click, selected })));
        };
        tab("M O D S", start, 43, () => filter("All"),
            () => !this._reading || (!settingsTabs.includes(this._topic) && this._topic !== places));
        tab("S E T T I N G S", start + 50, 67, () => this.choose(general),
            () => this._reading && settingsTabs.includes(this._topic));
        tab("W A Y P O I N T S", start + 124, 76, () => this.choose(places),
            () => this._reading && this._topic === places);
        this._tabs.push(panel.add(toolbarButton(ui, {
            style: "close", label: "Close", x: width - 24, y, width: 16, height: 16,
            click: () => { this._reading = false; this.close(); }
        })));
        this._profiles = this.dialogs.profileRail(side, head, height, () => { this._reading = false; });
        const layoutWidth = side - 16;
        panel.add(action(ui, "Layout", 8, height - sizes.control - 6, layoutWidth, () => this.openLayout()));
        const room = width - side - 12, search = Math.min(115, room * .32);
        const filters: Filter[] = ["All", "New", "HUD", "Server", "Mechanic"];
        const lengths = filters.map(value => brush.measure(value.toUpperCase(), TAB_FONT_SIZE, "title"));
        const extra = (room - search - 36 - lengths.reduce((sum, size) => sum + size, 0)) / filters.length;
        let x = side + 4;
        filters.forEach((value, i) => {
            const w = lengths[i] + extra;
            const button = panel.add(toolbarButton(ui, {
                label: value.toUpperCase(), style: value === "New" ? "new" : "filter",
                x: brush.snap(x), y: head + 9, width: brush.snap(x + w - 3) - brush.snap(x), height: sizes.control,
                click: () => filter(value), selected: () => this._filter === value && !this._query
            }));
            this._filters.push(button);
            x += w;
        });
        this._filters.push(panel.add(viewTools(ui, x, head + 9, {
            rows: () => this._rows,
            sorted: () => this._sort !== "Default",
            toggleView: () => { this._rows = !this._rows; this._find(); },
            sort: () => this.dialogs.sort(this._sort, sort => { this._sort = sort; this._find(); }),
            hint: text => this._tip(text, x + 16, head + 28)
        })));
        this._search(ui, search, width - 8, head + 9);
    }

    /** A tooltip for the view and sort buttons. */
    private _tip(text: string, x: number, y: number) {
        this._hint?.dispose();
        this._hint = undefined;
        if (!text) return;
        const { brush, panel } = this, { fonts, colors, shape } = theme, width = Math.ceil(brush.measure(text, fonts.smallSize)) + 12, height = fonts.smallSize + 8;
        this._hint = panel.add(brush.draw(width, height, () => {
            const radius = Math.min(shape.controlRadius, height / 2);
            brush.shadow(0, 0, width, height, radius, Math.min(6, shape.shadow), 2);
            // Whatever is below must not shine through the words.
            brush.round(0, 0, width, height, radius, [colors.sheet[0], colors.sheet[1], colors.sheet[2], 1]);
            brush.ring(0, 0, width, height, radius, colors.edge);
            brush.text(text, width / 2, (height - fonts.smallSize) / 2, { size: fonts.smallSize, align: "center" });
        }, brush.snap(Math.max(4, x - width / 2)), brush.snap(y)));
    }

    /** Show the features of a category. */
    open(group: Group) {
        const other = group !== this._group || !!this._query;
        this._filter = undefined;
        this._direct = undefined;
        this._group = group;
        this._query = "";
        this.search.value = "";
        this._reading = false;
        this._listAt = 0;
        this._find();
        if (other) this._listEntrance.play(theme.motion.category, 0, 5);
    }
    /** Show the settings of a feature. */
    choose(topic: Topic) {
        if (topic !== this._direct) this._direct = undefined;
        const other = topic !== this._topic || !this._reading;
        this._topic = topic;
        this._reading = true;
        if (other) this._pageAt = 0;
        this._show(other);
    }
    /** Side buttons of the HUD editor also work when returning to an existing menu. */
    shortcut(target?: string) {
        if (!target) return;
        if (target === "settings") this.choose(general);
        if (target === "waypoints") this.choose(places);
    }

    /** A shortcut opened this page from the world, so Escape goes straight back to play. */
    openDirect(topic: Topic) {
        this.choose(topic);
        this._direct = topic;
    }

    openLayout(topic?: Topic) {
        this.game.currentMenu = new LayoutEditor(this.game, this, target => {
            this.game.currentMenu = this;
            this.shortcut(target);
        }, menuKey.code, topic && widgetFor(topic.id));
    }

    private _toggle(topic: Topic) {
        if (!topic.enabled) return;
        topic.enabled.set(!topic.enabled.value);
        if (!this._reading && this._sort === "Enabled") this._find();
    }

    /** Fill the list for the category or the search. */
    private _find() {
        this.shown = shownTopics(this._query, this._group, this._filter, this._sort, favorites.value);
        const built = buildCards({
            ui: this._ui, brush: this.brush, list: this.list, rows: this._rows, sort: this._sort, query: this._query,
            selected: topic => topic === this.topic && this._keyed,
            choose: topic => this.choose(topic),
            gear: topic => this.dialogs.gear(topic, id => this._pin(id)),
            pin: id => this._pin(id),
            toggle: topic => this._toggle(topic)
        }, this.shown);
        this.columns = built.columns;
        this.row = built.row;
        this._cards = built.cards;
        this._show();
    }

    /** Build the page of the chosen feature. */
    private _show(entering = false) {
        const { _ui: ui, brush, topic } = this, { sizes, colors } = theme;
        if (typing.field !== this.search) typing.field?.end();
        this._tip("", 0, 0);
        this._take?.();
        this._take = undefined;
        this._detail?.dispose();
        this._detail = this.page = undefined;
        this._follow = [];
        const reading = this._reading;
        this.search.node.setLayout({ x: this._searchX, y: this._searchY });
        if (typing.field === this.search) this.search.input.syncBounds();
        this.list.node.visible = !reading;
        this._paint();
        for (const filter of this._filters) filter.visible = !reading;
        if (!topic || !reading) return;

        const { x, y, width, height } = this._detailBox;
        const pad = sizes.padding, line = sizes.settingsHeader, inner = width - pad * 2;
        const detail = this._detail = this.panel.add(ui.group([], { layout: { x, y, width, height } }));
        const tabs = settingsTabs.includes(topic);
        detail.add(brush.draw(width, height, () => {
            brush.round(0, 0, width, height, 5, colors.rail);
            brush.rect(0, line, width, 1, colors.edge);
        }));
        // Keep search above the detail background and available on all pages.
        this.search.node.setLayout({ x: this._searchX - (tabs ? 6 : 25), y: y + (line - sizes.control) / 2 });
        this.panel.add(this.search.node);
        this._follow.push(settingsHeader(ui, detail, topic, Number(this.search.node.layout.width), {
            choose: tab => this.choose(tab),
            gear: () => this.dialogs.gear(topic, id => this._pin(id)),
            back: () => this.navigateBack()
        }));

        const foot = sizes.footer, gap = 3 + sizes.scrollbar;
        const scroll = this.page = new Scroll(ui, pad, line + 2, inner + Math.min(gap, pad), height - line - foot - 4, 3, at => {
            this._pageAt = at;
            // The browser's field does not move along.
            if (typing.field !== this.search) typing.field?.end();
        });
        detail.add(scroll.node);
        const page: Page = {
            ui, brush, scroll, width: Math.floor(scroll.inner),
            follow: update => { this._follow.push(update); },
            nextKey: take => {
                this._take?.();
                this._take = take;
            }
        };
        buildSettings(page, topic, detail, {
            move: () => this.openLayout(topic),
            refresh: this._changed,
            rebuild: () => this._show()
        });
        scroll.to(this._pageAt, false);
        if (entering) new Entrance(ui.hud.scene, detail).play(theme.motion.page, 10, 0);
    }

    private _paint() {
        for (const card of this._cards) card.update();
        for (const tab of this._tabs) tab.redraw();
        for (const filter of this._filters) filter.redraw();
    }
    private readonly _changed = () => {
        if (this.list.node.visible) for (const card of this._cards) card.update();
        for (const update of this._follow) update();
    };
    override onShow() {
        settingChanges.add(this._changed);
        super.onShow();
    }
    override onQuit() {
        settingChanges.delete(this._changed);
        this._take = undefined;
        return super.onQuit();
    }
    protected override rebuild() {
        // A new page gets no key from the old one.
        this._take = undefined;
        super.rebuild();
    }

    protected wheel(event: WheelEvent) {
        // A two-finger gesture can start without a pointermove, including over a native text field.
        const { deltaMode, deltaY } = event;
        if (this.dialogs.popup || !Number.isFinite(deltaY) || !deltaY) return;
        const { scene } = this._ui.hud;
        const viewport = HudViewport.bounds(scene, this.game.renderer.canvasElement);
        const x = event.clientX - viewport.left, y = event.clientY - viewport.top;
        for (const scroll of [this.list, this.page, this._profiles]) {
            if (!scroll?.node.visible) continue;
            const bounds = scene.bounds(scroll.node);
            if (!bounds || x < bounds.x || x >= bounds.x + bounds.width || y < bounds.y || y >= bounds.y + bounds.height) continue;
            scroll.wheel(deltaMode, deltaY, bounds.height);
            return;
        }
    }

    override key(event: KeyboardEvent) {
        if (this.dialogs.popup) { this.dialogs.key(event); return true; }
        if (this._take) {
            if (!event.repeat) {
                const take = this._take;
                this._take = undefined;
                take(event.code);
                this._changed();
            }
            return true;
        }
        if (event.code === menuKey.code) {
            if (!event.repeat) { this._reading = false; this.close(); }
            return true;
        }
        if (event.altKey || event.metaKey) return;
        if (event.ctrlKey ? event.code === "KeyF" : event.key === "/") {
            this.search.begin();
            this.search.input.element.select();
            return true;
        }
        const { shown, columns } = this, at = shown.indexOf(this._topic), reading = this._reading;
        if (reading && settingsTabs.includes(this._topic) && (event.code === "ArrowLeft" || event.code === "ArrowRight")) {
            const direction = event.code === "ArrowRight" ? 1 : -1;
            this.choose(settingsTabs[(settingsTabs.indexOf(this._topic) + direction + settingsTabs.length) % settingsTabs.length]);
            return true;
        }
        const category = (by: number) => { this.open(groups[(groups.indexOf(this._group) + by + groups.length) % groups.length]); };
        const go = (by: number) => {
            const next = at < 0 ? 0 : Math.max(0, Math.min(shown.length - 1, at + by));
            this._keyed = true;
            if (!shown[next] || next === at) { this._paint(); return; }
            const line = Math.floor(next / columns) * this.row;
            // Over the list a page only opens when the player asks for it.
            if (!reading) {
                this._topic = shown[next];
                this._paint();
            } else this.choose(shown[next]);
            this.list.show(line, line + this.row);
        };
        switch (event.code) {
            case "ArrowUp": go(reading ? -1 : -columns); return true;
            case "ArrowDown": go(reading ? 1 : columns); return true;
            // Cards lie beside each other, so there these keys walk through them.
            case "ArrowLeft": if (columns > 1) go(-1); else category(-1); return true;
            case "ArrowRight": if (columns > 1) go(1); else category(1); return true;
            case "Tab": category(event.shiftKey ? -1 : 1); return true;
            case "PageUp": category(-1); return true;
            case "PageDown": category(1); return true;
            case "Enter": case "NumpadEnter":
            case "Space":
                if (at < 0 || event.repeat) return true;
                // Enter opens the page where that takes a step of its own. Anywhere else both keys turn the switch.
                if (event.code !== "Space" && !reading) this.choose(shown[at]);
                else this._toggle(shown[at]);
                return true;
        }
        // Typing searches. The letter goes on into the field, which has the focus now.
        if (event.key.length === 1 && !event.ctrlKey) this.search.begin();
    }
    protected override back() {
        if (this.dialogs.popup) { this.dialogs.back(); return true; }
        if (this._take) {
            this._take();
            this._take = undefined;
            return true;
        }
        if (!this._reading || this._direct === this.topic) return false;
        this._reading = false;
        if (this._sort === "Enabled" && !this._topic?.enabled?.value) this._find();
        else this._show();
        this._listEntrance.play(theme.motion.page, -8, 0);
        return true;
    }
}

export const menuKey = menuPage.key("menu", {
    label: "Open the Solar menu", default: "ShiftRight",
    onPress: game => {
        const previous = game.currentMenu;
        game.currentMenu = new LayoutEditor(game, previous, target => {
            const menu = new SolarMenu(game, previous);
            game.currentMenu = menu;
            menu.shortcut(target);
        }, menuKey.code);
    }
});
