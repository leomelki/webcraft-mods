import { test, type TestContext } from "webcraft/test";
import { HudViewport } from "webcraft/game";
import type { HudNode } from "webcraft";
import { Feature, features } from "../src/client/core/feature";
import { widgets } from "../src/client/core/widget";
import { typing } from "../src/client/menu/look";
import type { Field } from "../src/client/menu/Field";
import { profiles, switchProfile, deleteProfile } from "../src/client/menu/profiles";
import { pointCount } from "../src/client/world/places";
import { LayoutEditor } from "../src/client/menu/LayoutEditor";
import { gameFont, motion } from "../src/client/menu/options";
import type { Topic } from "../src/client/menu/topics";
import { menuKey, SolarMenu } from "../src/client/menu/SolarMenu";

// One of each kind, so the menu is tested with every control whatever the real features use.
const sample = new Feature("menu_sample", { label: "Sample of every control", description: "Only here while the tests run, to try each kind of setting that a feature can have.", category: "utility" });
const toggle = sample.setting("toggle", { label: "A switch", description: "With a line that explains it.", default: false });
const kinds = {
    toggle,
    number: sample.setting("number", { label: "A number", default: 40, min: 0, max: 100, step: 5, format: value => value + "%" }),
    few: sample.setting("few", { label: "A few choices", default: "low", choices: { low: "Low", mid: "Mid", high: "High" } }),
    many: sample.setting("many", {
        label: "Many choices", default: "dawn",
        choices: { dawn: "At the first light", noon: "In the middle of the day", dusk: "When the sun goes down", night: "At night" }
    }),
    color: sample.setting("color", { label: "A colour", default: "#ff7a33", color: true }),
    hidden: sample.setting("hidden", { label: "Only with the switch", default: false, showIf: () => toggle.value }),
    text: sample.setting("text", { label: "A text", default: "Hello" }),
    list: sample.setting("list", { label: "A list", default: ["Home"], hint: "Name of a place" })
};
const sampleKey = sample.page.key("menu_sample_key", { label: "A key", default: "F18" });

/** Run a test and put back every switch, place and setting it changed. */
async function tidy(run: () => Promise<void>) {
    const switches = features.map(one => [one.enabled, one.on] as const);
    const places = widgets.map(widget => [widget, widget.moved ? widget.place : undefined] as const);
    features.push(sample);
    // Without movement everything is where it belongs at once. One test of its own watches the movement.
    motion.set(false);
    try { await run(); } finally {
        motion.reset();
        gameFont.reset();
        features.splice(features.indexOf(sample), 1);
        for (const setting of [sample.enabled, ...Object.values(kinds)]) setting.reset();
        sampleKey.reset();
        for (const [enabled, was] of switches) enabled.set(was);
        for (const [widget, place] of places) if (place) widget.move(place); else widget.reset();
    }
}

const groupOf = (topic: Topic) => features.find(one => one.id === topic.id)?.options.category;
type Test = TestContext;
/** Use the pointer and the keyboard along the way that real ones take. */
function hands(t: Test) {
    const { scene } = t.game.renderer.overlay.hud;
    const menu = () => t.game.menus.current as SolarMenu;
    const editor = () => t.game.menus.current as LayoutEditor;
    /** From GUI pixels to pixels of the window. */
    const zoom = () => scene.bounds(scene.root).width / scene.width;
    const send = (type: "down" | "move" | "up", x: number, y: number, details = {}) => scene.pointer(type, 77, x * zoom(), y * zoom(), "mouse", { button: 0, buttons: type === "up" ? 0 : 1, ...details });
    /** The place of a widget, in GUI pixels. */
    const place = (node: HudNode) => {
        const bounds = scene.bounds(node), size = zoom();
        return { x: bounds.x / size, y: bounds.y / size, width: bounds.width / size, height: bounds.height / size };
    };
    const click = (x: number, y: number, details = {}) => {
        send("move", x, y);
        send("down", x, y, details);
        send("up", x, y, details);
    };
    const clickOn = (node: HudNode, shareX = 0.5, shareY = 0.5) => {
        const { x, y, width, height } = place(node);
        click(x + width * shareX, y + height * shareY);
    };
    const drag = (fromX: number, fromY: number, toX: number, toY: number, details = {}) => {
        send("move", fromX, fromY);
        send("down", fromX, fromY);
        for (let i = 1; i <= 8; i++) send("move", fromX + (toX - fromX) * i / 8, fromY + (toY - fromY) * i / 8, details);
    };
    const { host } = t.game;
    /** The test's window never has the keyboard or the mouse. Lend both for one event. */
    const lend = (run: () => void) => {
        const before = host.ownsKeyboard;
        host.ownsKeyboard = () => true;
        // Without the mouse a menu stays open until the browser has given it.
        Object.defineProperty(t.game, "awaitsMouse", { value: false, configurable: true });
        try { run(); } finally {
            host.ownsKeyboard = before;
            Reflect.deleteProperty(t.game, "awaitsMouse");
        }
    };
    const scrollAt = (x: number, y: number, deltaY: number, deltaMode = 0, ctrlKey = false) => {
        const canvas = t.game.renderer.canvasElement, view = HudViewport.bounds(scene, canvas);
        const event = new WheelEvent("wheel", { clientX: view.left + x * zoom(), clientY: view.top + y * zoom(),
            deltaMode, deltaY, ctrlKey, bubbles: true, cancelable: true });
        lend(() => canvas.dispatchEvent(event));
        return event;
    };
    const wheel = (x: number, y: number, deltaY: number, deltaMode = 0) => {
        send("move", x, y, { buttons: 0 });
        scrollAt(x, y, deltaY, deltaMode);
    };
    /** Write into a field that is open, letter after letter. */
    const write = ({ input: { element } }: Field, text: string) => {
        element.value = "";
        for (const letter of text) {
            element.value += letter;
            element.dispatchEvent(new InputEvent("input", { data: letter, bubbles: true }));
        }
    };
    const inField = ({ input: { element } }: Field, name: string, type = "keydown") =>
        lend(() => element.dispatchEvent(new KeyboardEvent(type, { key: name, code: name, bubbles: true, cancelable: true })));
    /** A key, sent to the page like that of a real keyboard. t.press sends it to the window itself, where the game's own Escape comes before that of the open screen. */
    const key = (code: string) => {
        for (const type of ["keydown", "keyup"]) lend(() => document.body.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true })));
    };
    const choose = async (id: string) => {
        const wanted = features.find(one => one.id === id);
        menu().open(wanted.options.category);
        const at = menu().shown.indexOf(wanted), line = Math.floor(at / menu().columns) * menu().row;
        menu().list.show(line, line + menu().row);
        // A player clicks what is there, not what is still on its way.
        menu().list.to(menu().list.at, false);
        clickOn(menu().items[at], 0.2, 0.3);
        t.check(menu().topic === wanted, "a click on " + wanted.options.label + " shows its page");
    };
    /** The block of a setting on the open page, scrolled into view. The first child of the column is the description. */
    const block = (at: number) => {
        const { page } = menu(), node = page.column.children[at + 1];
        scene.bounds(page.node);
        page.show(node.frame.y, node.frame.y + node.frame.height);
        return node;
    };
    return { menu, editor, scene, place, send, click, clickOn, drag, wheel, scrollAt, write, inField, key, choose, block };
}
async function openMenu(t: Test) {
    await t.press("ShiftRight");
    if (t.game.menus.current instanceof LayoutEditor) await t.tap("MODS");
    t.check(t.game.menus.current instanceof SolarMenu, "the key opens the menu");
    await t.until(() => (t.game.menus.current as SolarMenu).panel.opacity === 1, "it has faded in");
}

test("the menu opens with its key, lists features and switches them", t => tidy(async () => {
    const { menu, clickOn, choose, key } = hands(t);
    await t.press("ShiftRight");
    t.check(t.game.menus.current instanceof LayoutEditor, "Right Shift opens the HUD editor");
    t.check(hands(t).editor()["_brandHeight"] > 0, "the logo fits above the default shortcuts");
    await t.screenshot("editor");
    await t.tap("MODS");
    t.check(menu() instanceof SolarMenu && menu().shown.length >= features.length, "MODS shows the full grid");
    await t.screenshot("mods");
    const pin = menu().shown[1];
    clickOn(menu().items[1], .08, .08);
    t.check(menu().shown[0] === pin, "a favorite moves ahead of the other mods");
    clickOn(menu().items[0], .08, .08);
    t.check(menu().shown[1] === pin, "unpinning restores the original order");
    t.game.renderer.overlay.hud.setScale(1);
    try { await t.screenshot("desktop"); } finally { t.game.renderer.overlay.hud.setScale(0); }
    menu().open("hud");
    t.check(menu().shown.length > 0 && menu().shown.every(one => groupOf(one) === "hud"), "the list shows one category");
    await t.screenshot("menu");
    const fps = features.find(one => one.id === "fps"), row = menu().items[menu().shown.indexOf(fps)], before = fps.on;
    menu().list.to(Math.floor(menu().shown.indexOf(fps) / menu().columns) * menu().row, false);
    clickOn(row, .5, .92);
    t.equal(fps.on, !before, "the enable bar toggles the mod");
    await choose("fps");
    await t.screenshot("fps-options");
    const scale = menu().page.column.children[1].children[1];
    clickOn(scale, .6);
    t.check(widgets.find(widget => widget.feature === fps).place.scale > 1, "the menu scales the same widget as the editor");
    await t.tap("Reset");
    t.equal(fps.on, before, "and the reset puts it back");
    t.equal(widgets.find(widget => widget.feature === fps).place.scale, 1, "the scale resets");
    for (const group of ["combat", "camera", "visuals", "world", "utility"] as const) {
        menu().open(group);
        t.check(menu().shown.every(one => groupOf(one) === group), "the list shows the features of " + group);
    }
    key("ShiftRight");
    t.check(!t.game.menus.current, "the same key closes the menu");
}));

test("filter buttons, view toggle and sorting operate on the live registry", t => tidy(async () => {
    const { menu, clickOn } = hands(t);
    await openMenu(t);
    const filters = menu()["_filters"];
    clickOn(filters[1]);
    t.check(menu().shown.some(f => f.id === "height_limit") && !menu().shown.some(f => f.id === "cps"), "New is limited to recently added features");
    clickOn(filters[2]);
    t.check(menu().shown.length > 10 && menu().shown.every(f => widgets.some(w => w.feature === f)), "HUD limits the list to movable widgets");
    clickOn(filters[3]);
    t.check(menu().shown.some(f => f.id === "tab"), "Server includes Tab Editor");
    clickOn(filters[4]);
    t.check(menu().shown.some(f => f.id === "zoom"), "Mechanic includes Zoom");
    clickOn(filters[0]);
    clickOn(filters[5], .2);
    t.equal(menu().columns, 1, "list view");
    await t.screenshot("row-view");
    clickOn(filters[5], .2);
    t.check(menu().columns > 1, "card view");
    clickOn(filters[5], .8);
    await t.tap("Enabled");
    t.check(menu().shown.length > 0 && menu().shown.every(f => f.enabled?.value), "Enabled shows only active mods");
    clickOn(filters[0]);
    t.check(menu().shown.length >= features.length, "All clears the filter");
}));

test("scroll thumbs keep their grip and tabs return to the same filtered grid", t => tidy(async () => {
    const { menu, place, send, clickOn, key } = hands(t);
    await openMenu(t);
    clickOn(menu()["_filters"][1]);
    const grid = menu().list, box = place(grid.node);
    const x = box.x + box.width - 1, y = box.y + box.height * .18;
    t.check(grid.most > 0, "recent mods fill more than a page");
    send("down", x, y);
    t.equal(grid.at, 0, "grabbing inside a large thumb does not jump");
    send("move", x, y + box.height * .12);
    send("up", x, y + box.height * .12);
    const scrolled = grid.at;
    t.check(scrolled > 0 && scrolled < grid.most, "scrolling follows the grip");
    const names = menu().shown.map(topic => topic.id).join();
    clickOn(menu()["_tabs"][1]);
    key("Escape");
    t.equal(menu().shown.map(topic => topic.id).join(), names, "settings keep the filter");
    t.equal(grid.at, scrolled, "and scroll position");
}));

test("profile copies preserve switches, controls and moved widgets", t => tidy(async () => {
    const { menu, write, inField, clickOn, key } = hands(t);
    const fps = widgets.find(w => w.feature.id === "fps"), original = profiles.active, count = profiles.profiles.length;
    const previous = fps.feature.on;
    try {
        await openMenu(t);
        await t.tap("Save as new profile");
        const field = typing.field as Field;
        write(field, "HUD test");
        inField(field, "Enter");
        t.equal(profiles.profiles.length, count + 1, "profile saved");
        t.equal(profiles.active, count, "new copy is active");
        fps.feature.enabled.set(!previous);
        fps.move({ ...fps.home, x: -18 });
        const first = menu().shown[0];
        clickOn(menu().items[0], .92, .73);
        t.check(!!menu().dialogs.popup, "the gear opens a separate dialog");
        await t.screenshot("gear");
        clickOn(menu().dialogs.popup.children[1].children[2]);
        key("F17");
        key("Escape");
        t.check(!menu().dialogs.popup, "Escape returns to the grid");
        switchProfile(original);
        t.check(fps.feature.on === previous && !fps.moved, "original HUD restored");
        switchProfile(count);
        t.check(fps.feature.on !== previous && fps.place.x === -18, "saved HUD restored");
        const was = first.enabled.value;
        key("Escape");
        await t.press("F17");
        t.equal(first.enabled.value, !was, "per-mod toggle works in the world");
    } finally {
        switchProfile(original);
        if (profiles.profiles.length > count) deleteProfile(count);
    }
}));

test("settings tabs and waypoint actions are reachable from the grid", t => tidy(async () => {
    const { menu, clickOn, key } = hands(t);
    await openMenu(t);
    clickOn(menu()["_tabs"][1]);
    t.equal(menu().topic.id, "menu", "general settings");
    await t.screenshot("general");
    const header = () => menu()["_detail"].children[1];
    clickOn(header(), .32);
    t.equal(menu().topic.id, "performance", "performance settings");
    clickOn(header(), .52);
    t.equal(menu().topic.id, "controls", "control bindings");
    await t.screenshot("controls");
    clickOn(menu()["_tabs"][2]);
    t.equal(menu().topic.id, "waypoints", "waypoints page");
    const before = pointCount(t.game);
    await t.tap("Add");
    t.equal(pointCount(t.game), before + 1, "point added at player");
    await t.screenshot("waypoints");
    await t.tap("Delete");
    await t.tap("Confirm");
    t.equal(pointCount(t.game), before, "point removed on confirmation");
    key("Escape");
}));

test("every kind of setting has a control that works", t => tidy(async () => {
    const { menu, place, clickOn, drag, send, write, inField, key, choose, block, wheel } = hands(t);
    await openMenu(t);
    await choose("menu_sample");

    clickOn(block(0), 0.9, 0.2);
    t.check(kinds.toggle.value, "a click turns the switch on");

    const track = block(1).children[1], bar = place(track);
    drag(bar.x + 3, bar.y + 5, bar.x + bar.width * 0.75, bar.y + 5);
    t.equal(kinds.number.value, 75, "the slider follows the pointer in steps");
    send("move", bar.x + 900, bar.y + 90);
    t.equal(kinds.number.value, 100, "and stops at the end, also outside of its track");
    send("up", bar.x + 900, bar.y + 90);

    clickOn(block(2).children[1], 0.9);
    t.equal(kinds.few.value, "high", "a few choices lie side by side");
    clickOn(block(3).children[1], 0.9);
    t.equal(kinds.many.value, "noon", "the right half goes to the next choice");
    clickOn(block(3).children[1], 0.1);
    clickOn(block(3).children[1], 0.1);
    t.equal(kinds.many.value, "night", "the left half goes back, and around");

    clickOn(block(4).children[0]);
    const picker = block(4).children[1];
    t.check(picker.visible, "a click on the colour opens its sliders");
    clickOn(picker.children[0], 0.5);
    await t.screenshot("colour");
    t.check(/^#[0-9a-f]{6}$/.test(kinds.color.value) && kinds.color.changed, "saturation and value change the color");
    const muted = kinds.color.value;
    clickOn(picker.children[1], .5, .61);
    t.check(kinds.color.value !== muted, "the hue strip updates the color");
    clickOn(picker.children[2], .84, .93);
    t.equal(kinds.color.value, "#000000", "the black preset selects black");
    clickOn(block(4).children[0]);

    t.check(block(5).visible, "a setting with a condition shows while the condition holds");
    kinds.toggle.reset();
    t.check(!menu().page.column.children[6].visible, "and hides when it does not");

    clickOn(block(6).children[1]);
    const surface = () => [...document.querySelectorAll<HTMLInputElement>(".solar-field > input")].find(input => !input.hidden);
    const typed = (text: string, name: string) => {
        const element = surface();
        t.check(!!element, "a click opens the field of " + name);
        write({ input: { element } } as Field, text);
        return element;
    };
    typed("Good morning", "the text");
    t.equal(kinds.text.value, "Good morning", "typing changes the text");
    clickOn(block(7).children[0]);
    t.check(!surface(), "a click elsewhere ends the typing");

    const lines = () => block(7).children[1].children;
    clickOn(lines()[1]);
    const next = typed("Cave", "a new line");
    inField({ input: { element: next } } as Field, "Enter");
    t.equal(kinds.list.value.join(), "Home,Cave", "Enter adds the line");
    t.check(!!surface(), "and goes on with the next one");
    clickOn(block(7).children[0]);
    clickOn(lines()[0].children[1]);
    t.equal(kinds.list.value.join(), "Cave", "the cross removes a line");
    await t.screenshot("list");

    clickOn(block(8).children[1]);
    t.check(!!menu()["_take"], "a click on the key waits for another");
    key("Escape");
    t.equal(sampleKey.binding, "F18", "Escape keeps the old key");
    t.check(menu() instanceof SolarMenu, "and the menu");
    clickOn(block(8).children[1]);
    key("F19");
    t.equal(sampleKey.binding, "F19", "the next key is taken");

    const inside = place(menu().page.node);
    menu().page.to(0);
    wheel(inside.x + 20, inside.y + 20, 200);
    t.check(menu().page.at > 0, "the wheel scrolls the page");
    await t.tap("Reset");
    t.check(Object.values(kinds).every(setting => !setting.changed), "one button resets everything");
}));

test("the search finds features", t => tidy(async () => {
    const { menu, clickOn, write, inField, key, place, wheel } = hands(t);
    await openMenu(t);
    clickOn(menu().search.node);
    write(menu().search, "frame");
    t.check(menu().shown.length > 0 && menu().shown[0].id === "fps", "typing finds the frame rate, before features that only mention a frame");
    await t.screenshot("search");
    write(menu().search, "qqqq");
    t.equal(menu().shown.length, 0, "nothing fits nonsense");
    await t.screenshot("no-matches");
    write(menu().search, "frame");
    const second = menu().shown[1];
    inField(menu().search, "ArrowDown");
    inField(menu().search, "ArrowDown");
    inField(menu().search, "Enter");
    t.check(!!menu().page && menu().topic === second, "arrows and Enter open the highlighted search result");
    clickOn(menu().search.node);
    write(menu().search, "e");
    const list = place(menu().list.node);
    t.check(menu().list.most > 0, "many features fit one letter");
    wheel(list.x + 20, list.y + 20, 100);
    t.check(menu().list.at > 0, "the wheel scrolls the list");
    inField(menu().search, "Escape");
    inField(menu().search, "Escape", "keyup");
    t.check(menu() instanceof SolarMenu, "the first Escape only leaves the field");
    key("Escape");
    t.check(!t.game.menus.current, "the second one closes the menu");
}));

test("widgets are moved, scaled, aligned and reset", t => tidy(async () => {
    const { menu, editor, scene, place, send, click, drag, wheel, key } = hands(t);
    const fps = widgets.find(one => one.feature.id === "fps"), clock = widgets.find(one => one.feature.id === "clock");
    for (const widget of widgets) {
        widget.reset();
        widget.feature.enabled.set(widget === fps || widget === clock);
    }
    await openMenu(t);
    await t.tap("Layout");
    t.check(editor() instanceof LayoutEditor, "the button opens the layout editor");
    await t.until(() => clock.entry.node.frame.width > 12, "a widget that was just switched on shows itself, although the world stands still");
    await t.until(() => editor().items.length === 2 && editor().items.every(item => !item.empty), "every enabled widget is there, and no other");
    const middle = () => {
        const { x, y, width, height } = place(fps.entry.node);
        return [x + width / 2, y + height / 2] as const;
    };

    drag(...middle(), scene.width * 0.8, scene.height * 0.85);
    t.check(!editor().dock.visible, "the buttons leave while something moves");
    send("up", scene.width * 0.8, scene.height * 0.85);
    t.check(fps.place.ax === 1 && fps.place.ay === 1, "in the lower right it holds on to that corner");
    t.check(editor().dock.visible, "and come back");

    drag(...middle(), scene.width / 2 + 2, scene.height * 0.8);
    await t.screenshot("guides");
    send("up", scene.width / 2 + 2, scene.height * 0.8);
    t.check(fps.place.ax === 0.5 && fps.place.x === 0, "near the middle it snaps to the middle");
    drag(...middle(), scene.width / 2 + 2, scene.height * 0.8, { shiftKey: true });
    send("up", scene.width / 2 + 2, scene.height * 0.8);
    t.check(Math.abs(fps.place.x) >= 1, "Shift moves freely");

    const other = place(clock.entry.node), own = place(fps.entry.node);
    drag(...middle(), other.x + other.width - own.width / 2 + 1, scene.height * 0.5);
    send("up", 0, 0);
    const now = place(fps.entry.node);
    t.check(Math.abs(now.x + now.width - other.x - other.width) < 0.6, "it lines up with the edge of the clock");

    drag(...middle(), -50, -50);
    send("up", -50, -50);
    const edge = place(fps.entry.node);
    t.check(edge.x >= 0 && edge.y >= 0, "it cannot leave the window");

    fps.reset();
    await t.until(() => editor().items.find(item => item.widget === fps).left > scene.width / 2, "the editor tracks the return to the right lane");
    drag(...middle(), scene.width * 0.4, scene.height * 0.4, { shiftKey: true });
    send("up", 0, 0);
    wheel(...middle(), -100);
    t.equal(fps.place.scale, 1.1, "the wheel makes it larger");
    const big = place(fps.entry.node), cornerX = big.x + big.width, cornerY = big.y + big.height;
    drag(cornerX, cornerY, cornerX + big.width / 2, cornerY + big.height / 2);
    send("up", 0, 0);
    t.check(fps.place.scale > 1.5, "its corner scales it to " + fps.place.scale);
    const { x } = fps.place;
    key("ArrowRight");
    t.equal(fps.place.x, x + 1, "an arrow key moves it by one pixel");
    await t.tap("Reset");
    t.check(fps.place === fps.home, "the button brings it home");
    drag(...middle(), 90, 90);
    send("up", 90, 90);
    click(...middle(), { button: 2, buttons: 2 });
    t.check(fps.place === fps.home, "a right click does too");

    key("Escape");
    t.check(menu() instanceof SolarMenu, "Escape goes back to the menu");
    key("Escape");
    t.check(!t.game.menus.current, "and then to the game");
}));

test("a lane closes up when the player lets go, and names of empty widgets cover nothing", t => tidy(async () => {
    const { menu, editor, scene, place, send, drag, key } = hands(t);
    const [fps, cps, clock] = ["fps", "cps", "clock"].map(id => widgets.find(one => one.feature.id === id));
    for (const widget of widgets) {
        widget.reset();
        widget.feature.enabled.set(widget === fps || widget === cps || widget === clock);
    }
    await openMenu(t);
    await t.tap("Layout");
    await t.until(() => editor().items.length === 3 && editor().items.every(item => !item.empty), "three widgets are there");
    const home = place(fps.entry.node), second = place(cps.entry.node).y, third = place(clock.entry.node).y;
    t.check(home.y < second && second < third, "they lie below each other");
    const x = home.x + home.width / 2, y = home.y + home.height / 2;
    drag(x, y, x + 1, y + 1);
    send("up", x + 1, y + 1);
    t.check(!fps.moved && editor().chosen.widget === fps, "a click that slips by a pixel only chooses the widget");
    drag(x, y, scene.width * 0.6, scene.height * 0.6);
    await new Promise(resolve => setTimeout(resolve, 150));
    t.check(place(fps.entry.node).x > scene.width * 0.4, "the widget stays below the pointer");
    t.check(place(cps.entry.node).y === second && place(clock.entry.node).y === third, "the others wait while it moves");
    key("Escape");
    t.check(editor() instanceof LayoutEditor && !fps.moved && place(fps.entry.node).y === home.y, "Escape puts it back");
    send("up", x, y);
    drag(x, y, scene.width * 0.6, scene.height * 0.6);
    send("up", scene.width * 0.6, scene.height * 0.6);
    t.check(fps.moved && place(cps.entry.node).y === home.y && place(clock.entry.node).y === second, "and close up when the player lets go");
    await t.tap("Reset all");
    t.check(place(fps.entry.node).y === home.y && place(cps.entry.node).y === second, "Reset all brings the lane back");
    key("Escape");

    // Any set of widgets: all of them, and nine others that a simple rule picks.
    const { hud } = t.game.renderer.overlay;
    const where = () => widgets.map(({ entry: { node } }) => [node.layout.x, node.layout.y, node.layout.scale].join()).join(" ");
    const look = async (set: number, small: boolean) => {
        widgets.forEach(({ feature }, n) => feature.enabled.set(!set || (n * 7 + set * 5 + (n * n * set) % 11) % 3 > 0));
        await new Promise(resolve => setTimeout(resolve, 110));
        const before = where();
        menu().openLayout();
        const { items, dock } = editor(), name = "set " + set + (small ? " in a small window" : "");
        const boxes = [...items.filter(item => item.width).map(item => ({ item, ...item })), { item: undefined, left: dock.layout.x, top: dock.layout.y, width: dock.layout.width as number, height: dock.layout.height as number }];
        const covers = boxes.flatMap(one => boxes.filter(other => one.item?.empty && one !== other &&
            one.left < other.left + other.width && one.left + one.width > other.left && one.top < other.top + other.height && one.top + one.height > other.top)
            .map(other => one.item.widget.feature.id + " on " + (other.item?.widget.feature.id ?? "the buttons")));
        t.equal(covers.join(", "), "", "no name of an empty widget covers anything, " + name);
        const logo = editor()["_brandHeight"] * dock.layout.scale, half = editor()["_brandWidth"] * dock.layout.scale / 2;
        if (logo > 0) t.check(!items.some(i => i.width && i.left < scene.width / 2 + half && i.left + i.width > scene.width / 2 - half &&
            i.top + i.height > dock.layout.y - logo && i.top < dock.layout.y), "the brand clears all widgets, " + name);
        t.check(items.every(item => item.empty || item.width > 0), "every widget with a picture is there, " + name);
        if (!small) t.check(items.every(item => item.width > 0), "a large window has room for every name, " + name);
        t.equal(where(), before, "the editor moves nothing in the game, " + name);
        if (!set && !small) return;
        key("Escape");
    };
    try {
        for (let set = 1; set < 10; set++) await look(set, true);
        await look(0, true);
        hud.setScale(1);
        for (let set = 1; set < 10; set++) await look(set, false);
        await look(0, false);
        await t.screenshot("everything");
        key("Escape");
        t.check(menu() instanceof SolarMenu, "Escape goes back to the menu");
    } finally { hud.setScale(0); }
}));

test("a widget keeps its corner when the window changes, and the menu fits any size", t => tidy(async () => {
    const { menu, editor, scene, place, choose, clickOn, write, inField, key } = hands(t), { hud } = t.game.renderer.overlay;
    const clock = widgets.find(one => one.feature.id === "clock");
    clock.feature.enabled.set(true);
    try {
        await openMenu(t);
        await choose("menu_sample");
        for (const [scale, name] of [[1, "large"], [2.6, "small"], [3.4, "very small"]] as const) {
            hud.setScale(scale);
            const { x, y, width, height } = place(menu().panel);
            t.check(x >= 0 && y >= 0 && x + width <= scene.width && y + height <= scene.height, "the menu fits a " + name + " window of " + Math.round(scene.width) + " by " + Math.round(scene.height));
            await t.screenshot(name + " window");
        }
        t.check(!menu().list.node.visible && !!menu().page, "a very small window shows the page instead of the list");
        clickOn(menu().search.node);
        write(menu().search, "clock");
        t.check(menu().list.node.visible && !menu().page && menu().shown.includes(clock.feature), "a search shows its results there");
        inField(menu().search, "Enter");
        t.check(menu().topic === menu().shown[0] && !!menu().page, "Enter opens the first one");
        key("Escape");
        t.check(menu() instanceof SolarMenu && menu().list.node.visible, "Escape goes back to the list first");
        hud.setScale(1);
        await choose("menu_sample");
        await t.tap("Layout");
        await t.until(() => editor().items.some(item => item.widget === clock && !item.empty), "the clock shows itself");
        const gap = () => { const box = place(clock.entry.node); return Math.round(scene.width - box.x - box.width); }, before = gap();
        hud.setScale(2.6);
        t.equal(gap(), before, "the clock stays as far from the right edge");
    } finally {
        hud.setScale(0);
    }
}));

test("the pause menu has a button for the Solar menu", t => tidy(async () => {
    t.game.menus.openPause();
    const { key } = hands(t), pause = t.game.menus.current, buttons = [...pause.htmlElement.querySelectorAll("button")];
    t.check(buttons.length > 3, "the other buttons are still there");
    const button = buttons.find(item => item.textContent.includes("Solar Client"));
    const mark = button?.querySelector("img");
    await t.until(() => !!mark?.naturalWidth, "the bundled sun loads on the Solar button");
    await t.screenshot("pause");
    await t.tap("Solar Client");
    t.check(t.game.menus.current instanceof SolarMenu, "it opens the menu");
    key("Escape");
    t.check(t.game.menus.current === pause, "Escape goes back to the pause menu");
    t.equal(menuKey.definition.binding, "ShiftRight", "the key can be changed, and starts as the right Shift");
}));

const frames = async (count: number) => { while (count--) await new Promise(resolve => requestAnimationFrame(resolve)); };

test("Solar fonts load and the game font can be toggled while the menu is open", t => tidy(async () => {
    const { menu, choose } = hands(t);
    await openMenu(t);
    await t.until(() => !!menu().brush.family(), "the menu atlas is ready");
    for (const font of ['340 16px "Solar Text"', '750 16px "Solar Display"']) {
        const faces = await document.fonts.load(font);
        t.check(faces.some(face => face.status === "loaded"), font + " loaded");
    }
    const smooth = menu().brush.measure("Frame rate");
    gameFont.set(true);
    t.check(menu().brush.family() === "" && menu().brush.measure("Frame rate") !== smooth, "a player can have the game's own font instead");
    await choose("fps");
    t.check(!!menu().page, "and the menu works with it");
    gameFont.set(false);
    t.equal(menu().brush.measure("Frame rate"), smooth, "Solar metrics return without reopening the menu");
    t.equal(menu().topic.id, "fps", "the current settings page stays open");
}));

test("the menu supports the pointer, keyboard and search across GUI scales", t => tidy(async () => {
    const { menu, clickOn, place, write, key, scene, wheel } = hands(t), { hud } = t.game.renderer.overlay;
    const inside = (name: string) => {
        const panel = place(menu().panel);
        const holds = (node: HudNode) => { const box = place(node); return box.x >= panel.x - 0.6 && box.y >= panel.y - 0.6 && box.x + box.width <= panel.x + panel.width + 0.6 && box.y + box.height <= panel.y + panel.height + 0.6; };
        t.check(panel.x >= -0.6 && panel.y >= -0.6 && panel.x + panel.width <= scene.width + 0.6 && panel.y + panel.height <= scene.height + 0.6, "the menu fits, " + name);
        t.check([menu().search.node, ...menu().list.node.visible ? [menu().list.node] : [], ...menu().page ? [menu().page.node] : []].every(holds), "everything lies in it, " + name);
    };
    try {
        for (const scale of [1, 0, 3.4]) {
            hud.setScale(scale);
            const where = Math.round(scene.width) + " by " + Math.round(scene.height);
            await openMenu(t);
            menu().open("hud");
            inside(where);
            key("ArrowDown");
            key("ArrowDown");
            const at = menu().shown.indexOf(menu().topic);
            t.check(at > 0, "the arrow keys walk through the features, " + where);
            if (!menu().page) key("Enter");
            t.check(!!menu().page, "Enter opens a page that is not there yet, " + where);
            inside(where + " with a page");
            const { enabled } = menu().topic, was = enabled.value;
            key("Space");
            t.check(enabled.value !== was, "Space turns the switch, " + where);
            key("Tab");
            t.check(menu().shown.length > 0 && menu().shown.every(one => groupOf(one) === "combat"), "Tab goes to the next category, " + where);
            menu().open("hud");
            if (menu().list.most) {
                const box = place(menu().list.node);
                wheel(box.x + 9, box.y + 9, 100);
                t.check(menu().list.at > 0, "the wheel scrolls the list, " + where);
            }
            menu().list.to(0, false);
            clickOn(menu().items[0], 0.25, 0.3);
            t.check(menu().topic === menu().shown[0] && !!menu().page, "a click opens a page, " + where);
            clickOn(menu().search.node);
            write(menu().search, "frame");
            t.check(menu().list.node.visible && menu().shown[0].id === "fps", "the search shows its results, " + where);
            key("Escape");
            await t.close();
            if (t.game.menus.current) await t.close();
            t.check(!t.game.menus.current, "Escape leads out, " + where);
        }
    } finally {
        hud.setScale(0);
    }
}));

test("trackpad pixel bursts follow the fingers across GUI scales and stop on reversal", t => tidy(async () => {
    const { menu, scene, send, scrollAt, place, choose } = hands(t);
    const { hud } = t.game.renderer.overlay;
    await openMenu(t);
    motion.set(true);
    try {
        for (const scale of [0, 1, 2.6]) {
            hud.setScale(scale);
            const grid = menu().list;
            grid.to(0, false);
            const box = place(grid.node), x = box.x + box.width / 2, y = box.y + box.height / 2;
            const pixels = () => -grid.column.layout.y * scene.bounds(grid.node).height / grid.height;
            // Keep the last pointer move outside the list. Only the wheel has the actual position.
            send("move", 1, 1, { buttons: 0 });
            for (let i = 0; i < 32; i++) scrollAt(x, y, .75);
            t.check(Math.abs(pixels() - 24) < .01, "fractional events move 24 screen pixels before the next frame at scale " + scale);
            scrollAt(x, y, 280);
            t.check(Math.abs(pixels() - 304) < .01, "a fast swipe is not capped");
            scrollAt(x, y, -9);
            t.check(Math.abs(pixels() - 295) < .01, "reversal takes effect immediately");
            send("move", x, y, { buttons: 0 });
            scrollAt(1, 1, 45);
            t.check(!scrollAt(x, y, 45, 0, true).defaultPrevented, "pinch zoom stays with the browser");
            t.check(Math.abs(pixels() - 295) < .01, "outside input and pinch do not move the list");
            scrollAt(x, y, -10000);
            t.equal(grid.at, 0, "overscroll stops at the top");
            scrollAt(x, y, 1, WheelEvent.DOM_DELTA_PAGE);
            t.equal(grid.at, grid.height, "page scrolling uses the visible height");
            scrollAt(x, y, 5);
            await frames(3);
            t.check(Math.abs(pixels() - 5) < .01, "a new gesture cancels pending glide distance");
        }
        hud.setScale(0);
        motion.set(false);
        await choose("menu_sample");
        const page = menu().page, box = place(page.node), previous = menu().list.at;
        scrollAt(box.x + 12, box.y + 12, 24);
        t.check(page.at > 0 && menu().list.at === previous, "only the visible settings pane moves");
        await t.screenshot("trackpad-settings");
    } finally { hud.setScale(0); }
}));

test("movement never makes the player wait, and stops when nothing moves", t => tidy(async () => {
    const { menu, clickOn, place, wheel, key, scene, choose } = hands(t), moving = () => (scene["_animations"] as Set<unknown>).size;
    for (const { feature: one } of widgets) one.enabled.set(false);
    // The text fields follow their widgets with an animation of the runtime's own. Ours are the rest.
    motion.set(true);
    await t.press("ShiftRight");
    if (t.game.menus.current instanceof LayoutEditor) await t.tap("MODS");
    const stage = menu().panel.parent;
    t.check(stage.opacity < 1, "the menu fades in");
    menu().open("hud");
    const fps = features.find(one => one.id === "fps"), was = fps.on, index = menu().shown.indexOf(fps);
    const line = Math.floor(index / menu().columns) * menu().row;
    menu().list.show(line, line + menu().row);
    menu().list.to(menu().list.at, false);
    // Dispatch before yielding so even a slow first frame tests input during the fade.
    t.check(stage.opacity < 1, "the menu is still fading");
    clickOn(menu().items[index], .5, .92);
    t.check(fps.on !== was, "a click counts while it still fades");
    await t.until(() => stage.opacity === 1 && moving() === 0, "then everything rests");
    const { version } = scene.batch;
    await frames(5);
    t.equal(scene.batch.version, version, "and an open menu that nobody touches is not painted again");

    await choose("menu_sample");
    await t.until(() => moving() === 0, "the page has arrived");
    const page = menu().page, box = place(page.node);
    wheel(box.x + 20, box.y + 20, 3, WheelEvent.DOM_DELTA_LINE);
    t.check(page.at > 0 && -page.column.layout.y < page.at, "the page knows at once where it goes, and glides there");
    await t.until(() => -page.column.layout.y === page.at, "until it arrives");
    key("Escape");
    t.check(menu().list.node.visible, "Escape returns to the grid");
    key("Escape");
    t.check(!t.game.menus.current, "the game goes on at once");
    t.check(!stage.disposed && !stage.onPointer, "while the menu fades away, deaf to clicks");
    await t.until(() => stage.disposed && moving() === 0, "and then it is gone, and costs nothing");

    motion.set(false);
    await t.press("ShiftRight");
    if (t.game.menus.current instanceof LayoutEditor) await t.tap("MODS");
    t.check(menu().panel.parent.opacity === 1 && moving() === 0, "without movement everything is there at once");
}));
