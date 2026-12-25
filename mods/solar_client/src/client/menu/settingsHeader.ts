import type { HudNode, HudTools } from "webcraft";
import { theme } from "../core/theme";
import { Brush } from "./Brush";
import { drawSwitch, usable } from "./look";
import { Glide } from "./motion";
import { cog } from "./symbols";
import { settingsTabs, type Topic } from "./topics";

interface HeaderActions {
    choose(topic: Topic): void;
    gear(): void;
    back(): void;
}

/** Draw and hit-test using the same measurements, including the space reserved for search. */
export function settingsHeader(
    ui: HudTools, detail: HudNode, topic: Topic, searchWidth: number, actions: HeaderActions
) {
    const brush = Brush.of(ui);
    const { sizes, colors } = theme;
    const { enabled } = topic;
    const tabs = settingsTabs.includes(topic);
    const width = Number(detail.layout.width), height = sizes.settingsHeader;
    const tabWidth = (width - searchWidth - 12) / settingsTabs.length;
    const switchX = width - sizes.switchWidth - searchWidth - 33;
    const switchY = brush.snap((height - sizes.switchHeight) / 2);
    const label = topic.options.label.toUpperCase();
    const spaced = label.split("").join(" ");
    const room = switchX - 33;

    const head = detail.add(brush.draw(width, height, () => {
        if (tabs) {
            settingsTabs.forEach((tab, i) => {
                if (tab === topic) brush.round(3 + tabWidth * i, 3, tabWidth - 3, height - 6, 3, colors.chosen);
                brush.text(brush.fit(tab.options.label.toUpperCase(), tabWidth - 7, 7, "title"),
                    2 + tabWidth * (i + .5), (height - 7) / 2,
                    { size: 7, role: "title", align: "center", color: tab === topic ? colors.text : colors.faint });
            });
            return;
        }
        brush.ring(6, height / 2 - 7.5, 15, 15, 7.5, colors.edge);
        brush.symbol("M4 12h16M4 12l7-7m-7 7 7 7", 8.5, height / 2 - 5, 10, colors.faint);
        const title = brush.measure(spaced, 9, "title") <= room ? spaced : label;
        brush.text(brush.fit(title, room, 9, "title"), 28, (height - 9) / 2, { role: "title", size: 9 });
        brush.symbol(cog, width - 18, height / 2 - 6, 12, colors.faint);
        if (enabled) drawSwitch(brush, switchX, switchY, turn.value);
    }));
    const turn = new Glide(ui.hud.scene, head, Number(enabled?.value ?? false), () => head.redraw());
    usable(ui, head, {
        click: x => {
            if (tabs) {
                const tab = settingsTabs[Math.floor((x - 2) / tabWidth)];
                if (tab) actions.choose(tab);
            } else if (enabled && x > width - 24) actions.gear();
            else if (enabled && x >= switchX - 3 && x <= switchX + sizes.switchWidth + 3) enabled.set(!enabled.value);
            else if (x <= 28) actions.back();
        }
    });
    return () => turn.to(Number(enabled?.value ?? false), theme.motion.switch);
}
