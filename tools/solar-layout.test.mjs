import assert from "node:assert/strict";
import { test } from "node:test";
import { menuGeometry } from "../mods/solar_client/src/client/menu/geometry.ts";
import { HudLayout } from "../mods/solar_client/src/client/core/layout.ts";

function add(layout, ax, order) {
    return layout.add({ ax, ay: 0, x: 0, y: order, scale: 1 });
}

test("a stationary HUD skips packing until a measurement changes", () => {
    const layout = new HudLayout();
    const first = add(layout, 0, 1), second = add(layout, 0, 2);
    function tick() {
        layout.measure(first, 72, 12, true);
        layout.measure(second, 36, 12, true);
        return layout.arrange(320, 180);
    }
    assert.equal(tick(), true);
    for (let i = 0; i < 1000; i++) assert.equal(tick(), false);
    const original = second.displayed.y;
    layout.measure(first, 72, 23, true);
    assert.equal(layout.arrange(320, 180), true);
    assert.equal(second.displayed.y, original + 11);
    layout.measure(first, 72, 23, false);
    layout.arrange(320, 180);
    assert.equal(second.displayed.y, first.displayed.y);
    assert.equal(tick(), true);
    assert.equal(second.displayed.y, original);
});

test("saved slots reserve space and releasing them restores registration order", () => {
    const layout = new HudLayout();
    const later = add(layout, 1, 5), earlier = add(layout, 1, -1), custom = add(layout, 0, 0);
    for (const slot of [later, earlier, custom]) layout.measure(slot, 64, 12, true);
    layout.arrange(320, 180);
    const start = earlier.displayed.y;
    assert.ok(start < later.displayed.y);
    const saved = Object.freeze({ ax: 1, ay: 0, x: -4, y: start, scale: 1.5 });
    layout.measure(custom, 64, 12, true, saved);
    layout.arrange(320, 180);
    assert.ok(earlier.displayed.y >= start + 18);
    layout.measure(custom, 64, 12, true);
    layout.arrange(320, 180);
    assert.equal(earlier.displayed.y, start);
});

test("viewport fitting is reversible and never commits intermediate trial scales", () => {
    const layout = new HudLayout();
    const manual = add(layout, 1, 0), compass = add(layout, .5, 0);
    const saved = Object.freeze({ ax: 0, ay: 0, x: 410, y: 210, scale: 1.5 });
    layout.measure(manual, 90, 12, true, saved);
    layout.measure(compass, 260, 16, true);
    for (const [width, height] of [[640,360], [220,160], [640,360]]) {
        assert.equal(layout.arrange(width, height), true);
        assert.equal(layout.arrange(width, height), false);
        assert.ok(manual.displayed.x + 90 * manual.displayed.scale <= width);
        assert.ok(manual.displayed.y + 12 * manual.displayed.scale <= height);
        assert.ok(compass.displayed.scale * 260 <= width);
    }
    assert.deepEqual(manual.displayed, saved);
    assert.equal(compass.displayed.scale, 1);
});

test("the menu stays centered and both views fit across viewport sizes", () => {
    for (const [width, height] of [[640, 360], [320, 180], [188, 106], [240, 450], [1366, 768]]) {
        const menu = menuGeometry(width, height);
        assert.ok(menu.x >= 0 && menu.y >= 0);
        assert.equal(menu.x * 2 + menu.width * menu.scale, width);
        assert.equal(menu.y * 2 + menu.height * menu.scale, height);
        for (const box of [menu.list, menu.detail]) {
            assert.ok(box.width > 0 && box.height > 0 && box.y >= menu.head);
            assert.ok(box.x >= menu.side && box.x + box.width <= menu.width);
            assert.ok(box.y + box.height <= menu.height);
        }
    }
});

test("desktop layout keeps the profile rail and the grid aligned with settings", () => {
    const menu = menuGeometry(640, 360);
    assert.deepEqual([menu.width, menu.height, menu.scale, menu.side], [494, 303, 1, 106]);
    assert.deepEqual(menu.list, { x: 110, y: 64, width: 376, height: 234 });
    assert.deepEqual(menu.detail, { x: 110, y: 42, width: 376, height: 255 });
});
