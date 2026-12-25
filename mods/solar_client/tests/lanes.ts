import { test } from "webcraft/test";
import { widgets, type Widget } from "../src/client/core/widget";

const box = ({ entry: { node }, displayed: place }: Widget, width: number, height: number) => {
    const w = node.frame.width * place.scale, h = node.frame.height * place.scale, x = place.x + (width - w) * place.ax;
    const y = place.y + (height - h) * place.ay;
    return { x, y, right: x + w, bottom: y + h, empty: w < 1 || h < 1 || !node.visible || node.opacity === 0 };
};
function overlaps(list: readonly Widget[], width: number, height: number) {
    const found: string[] = [], boxes = list.map(widget => box(widget, width, height));
    boxes.forEach((a, i) => boxes.forEach((b, j) => {
        if (j <= i || a.empty || b.empty) return;
        if (a.x < b.right - .5 && b.x < a.right - .5 && a.y < b.bottom - .5 && b.y < a.bottom - .5) found.push(list[i].feature.id + " and " + list[j].feature.id);
    }));
    return found;
}

test("widgets that nobody moved stay clear of each other", async t => {
    const kept = widgets.map(({ feature }) => feature.on), { width, height } = t.game.renderer.overlay.hud.scene;
    t.equal(overlaps(widgets, width, height).join(", "), "", "what is on by default");
    for (const { feature } of widgets) feature.enabled.set(true);
    await t.ticks(6);
    await t.screenshot("dense-hud");
    t.equal(overlaps(widgets, width, height).join(", "), "", "all lanes stay clear of one another and fixed readouts");
    for (const ax of [0, .5, 1]) {
        const lane = widgets.filter(({ home }) => home.ay === 0 && home.ax === ax);
        t.check(lane.length > 1, "there are widgets in lane " + ax);
        t.equal(overlaps(lane, width, height).join(", "), "", "lane " + ax);
    }
    const fps = widgets.find(({ feature }) => feature.id === "fps"), cps = widgets.find(({ feature }) => feature.id === "cps");
    fps.reset();
    cps.reset();
    const below = cps.place.y;
    fps.move({ ...fps.home, y: fps.home.y + 5 });
    t.equal(overlaps([fps, cps], width, height).join(", "), "", "a widget goes around one that was moved a little");
    t.check(cps.place.y > fps.place.y, "and stays below it");
    fps.reset();
    t.equal(cps.place.y, below, "it returns when the other one does");
    fps.feature.enabled.set(false);
    t.check(cps.place.y < below, "the next one takes the free room");
    const { hud } = t.game.renderer.overlay;
    try {
        for (const zoom of [1, 2.6]) {
            hud.setScale(zoom);
            await t.ticks(3);
            const { width, height } = hud.scene;
            t.equal(overlaps(widgets, width, height).join(", "), "", "all lanes stay clear at scale " + zoom);
            for (const widget of widgets) {
                const b = box(widget, width, height);
                if (!b.empty) t.check(b.x >= -.5 && b.y >= -.5 && b.right <= width + .5 && b.bottom <= height + .5,
                    widget.feature.id + " fits at scale " + zoom);
            }
        }
    } finally {
        hud.setScale(0);
        widgets.forEach(({ feature }, i) => feature.enabled.set(kept[i]));
    }
    await t.ticks(2);
});
