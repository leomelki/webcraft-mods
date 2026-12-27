import { test } from "webcraft/test";
import { catalog } from "../src/client/core/catalog";
import { features } from "../src/client/core/feature";
import { isKey } from "../src/client/core/keys";
import { readLayout, widgets } from "../src/client/core/widget";
import { entriesOf, settingsTabs, shownTopics } from "../src/client/menu/topics";

test("the release catalog matches live features and their controls", t => {
    const ids = features.map(f => f.id);
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const available = Object.keys(catalog).filter(id => id !== "memory" || Number.isFinite(heap?.usedJSHeapSize));
    t.equal(ids.sort().join(), available.sort().join(), "every supported feature registers exactly once");

    const bindings = entriesOf(settingsTabs.find(tab => tab.id === "controls"));
    for (const feature of features) {
        const entries = entriesOf(feature);
        t.check(!entries.includes(feature.enabled), feature.id + " has one switch in the page header");
        t.check(feature.settings.every(setting => entries.includes(setting)), feature.id + " exposes all its settings");
        t.check(!bindings.includes(feature.toggle), feature.id + " toggle is handled by the gear dialog");
        for (const entry of entries) if (isKey(entry))
            t.check(bindings.includes(entry), entry.id + " is also available on the Controls tab");
    }
    const hud = shownTopics("", "hud", "HUD", "Default", []);
    t.equal(hud.map(f => f.id).sort().join(), widgets.map(w => w.feature.id).sort().join(), "HUD contains exactly the movable features");
    t.equal(shownTopics("frame rate", "world", "Server", "Default", [])[0].id, "fps", "search uses player terminology regardless of the active filter");
    t.check(entriesOf(features.find(f => f.id === "stopwatch")).some(e => isKey(e) && e.id.endsWith(":stopwatch_key")),
        "stopwatch owns its shortcut");
});


test("corrupt HUD positions do not invalidate neighboring widgets", t => {
    const valid = { ax: .5, ay: 1, x: -25, y: -4, scale: 1.1 };
    const layout = readLayout({ fps: valid, cps: { ...valid, scale: 0 }, position: { ...valid, x: NaN }, keys: null });
    t.equal(Object.keys(layout).join(), "fps", "only valid transforms make it to the renderer");
    t.equal(layout.fps.x, -25, "signed offsets preserved");
    t.check(layout.fps !== valid, "saved layouts are independent of their source profile");
});
