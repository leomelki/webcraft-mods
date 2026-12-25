import type BossBars from "/js/mc/client/server/BossBars";
import type Titles from "/js/mc/client/server/Titles";
import type ChatController from "/js/mc/client/chat/ChatController";
import type Language from "/js/mc/client/localization/Language";
import type Scoreboard from "/js/mc/client/scoreboard/Scoreboard";
import type HudFont from "/js/mc/renderer/hud/HudFont";
import type { HudLayout } from "/js/mc/renderer/hud/HudNode";
import type { HudRegion } from "/js/mc/renderer/hud/HudTexture";
import type BossArtwork from "/js/mc/renderer/overlay/BossArtwork";
import HudBossOverlay from "/js/mc/renderer/overlay/HudBossOverlay";
import HudScoreboard from "/js/mc/renderer/overlay/HudScoreboard";
import HudTitles from "/js/mc/renderer/overlay/HudTitles";
import { type HudNode, Mixin, type Setting } from "webcraft";
import type { FeatureId } from "../core/catalog";
import { feature, type Feature } from "../core/feature";

/** A part of the game's own HUD that can be hidden or scaled. It changes when a setting does, not in every frame. */
class Part {
    private readonly _feature: Feature;
    private readonly _show: Setting<boolean>;
    private readonly _size: Setting<number>;
    private _node?: HudNode;
    constructor(id: FeatureId, private readonly _layout: HudLayout) {
        this._feature = feature(id);
        this._show = this._feature.setting("show", { label: "Show", default: true });
        this._size = this._feature.setting("size", {
            label: "Size", default: 80, min: 40, max: 200, step: 5, format: value => value + "%"
        });
        for (const setting of [this._feature.enabled, this._show, this._size]) setting.onChange(() => { this._apply(); });
    }
    get hidden() { return this._feature.on && !this._show.value; }
    get scale() { return this._feature.on ? this._size.value / 100 : 1; }
    /** The game makes a new one when the player changes resource packs. */
    take(node: HudNode) { this._node = node; this._apply(); }
    private _apply() {
        if (!this._node || this._node.disposed) return;
        this._node.setLayout({ ...this._layout, scale: this.scale });
        this._node.opacity = this.hidden ? 0 : 1;
    }
}
const sidebar = new Part("scoreboard", {});
const bosses = new Part("bossbars", { anchorX: .5, pivotX: .5 });
const titles = new Part("titles", { anchorX: .5, pivotX: .5, anchorY: .5, pivotY: .5 });

@Mixin
class Sidebar extends HudScoreboard {
    solar_y = 0;
    constructor(board: Scoreboard, font: HudFont, white: HudRegion) {
        super(board, font, white);
        sidebar.take(this);
    }
    override setLayout(update: HudLayout) {
        if (update.y === undefined && update.scale === undefined) return super.setLayout(update);
        // The game says how far above the middle the list begins. A smaller list begins lower.
        this.solar_y = update.y ?? this.solar_y;
        return super.setLayout({ ...update, y: this.solar_y * sidebar.scale });
    }
}

@Mixin
class BossBarSize extends HudBossOverlay {
    constructor(font: HudFont, white: HudRegion, artwork: BossArtwork, chat: ChatController, language: Language) {
        super(font, white, artwork, chat, language);
        bosses.take(this);
    }
    override update(bars: BossBars | undefined, now: number, screenHeight: number) {
        super.update(bosses.hidden ? undefined : bars, now, screenHeight);
    }
}

@Mixin
class TitleSize extends HudTitles {
    constructor(font: HudFont, white: HudRegion, chat: ChatController, language: Language) {
        super(font, white, chat, language);
        titles.take(this);
    }
    override update(shown: Titles | undefined, partialTicks: number) {
        super.update(titles.hidden ? undefined : shown, partialTicks);
    }
}
