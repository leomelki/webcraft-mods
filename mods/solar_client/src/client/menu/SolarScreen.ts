import type InGameHud from "/js/mc/renderer/overlay/InGameHud";
import { type HudNode, HudScreen, type HudTools } from "webcraft";
import { type Color, theme } from "../core/theme";
import { arrange, widgets } from "../core/widget";
import { Brush } from "./Brush";
import { typing } from "./look";
import { Entrance, leave } from "./motion";
import { gameFont, liveHud } from "./options";

/** What the menu and the layout editor share. */
export abstract class SolarScreen extends HudScreen {
    /** The screen darkens the world itself, so that the shade can fade as well. */
    override dim = 0;
    /** Where the pointer is, in GUI pixels. */
    protected pointerX = 0;
    protected pointerY = 0;
    /** Paints this screen. */
    brush: Brush;
    private _stage?: HudNode;
    private _events?: AbortController;
    private _size = "";
    private _fresh = false;
    /** What lies over the world behind the screen. */
    protected abstract readonly shade: Color;
    /** The wheel turned over the screen. */
    protected abstract wheel(event: WheelEvent): void;
    /** Escape was pressed. Return true when that closed something smaller than the screen. */
    protected back(): boolean { return false; }
    protected abstract draw(ui: HudTools, stage: HudNode): void;

    build(ui: HudTools, root: HudNode) {
        const { scene } = ui.hud;
        root.onPointerMove = event => {
            this.pointerX = event.x;
            this.pointerY = event.y;
        };
        this.brush = Brush.of(ui);
        this.brush.onready = this._renew;
        this.brush.begin();
        this._size = scene.width + " " + scene.height + " " + this.brush.scale;
        const stage = this._stage = root.add(ui.group([ui.panel(this.shade, { layout: { width: "100%", height: "100%" } })], { layout: { width: "100%", height: "100%" } }));
        arrange();
        this.draw(ui, stage);
        if (this._fresh) new Entrance(scene, stage).play(theme.motion.open);
        this.entered(this._fresh);
        this._fresh = false;
    }
    /** Everything is built. `fresh` is false when it was only built again, as after a change of the window. */
    protected entered(_fresh: boolean): void {}
    // With a captured pointer the browser keeps Escape for itself, and the game would show its pause menu instead of going back.
    override keepsPointerLock() { return false; }
    override attachHud(hud: InGameHud) {
        super.attachHud(hud);
        hud?.input.setVirtualCursor(false);
    }
    override onShow() {
        this._fresh = true;
        super.onShow();
        this._events = new AbortController();
        const { signal } = this._events;
        addEventListener("wheel", event => {
            if (this.game.keyboardInputEnabled === false || event.ctrlKey) return;
            event.preventDefault();
            this.wheel(event);
        }, { capture: true, passive: false, signal });
        const stop = gameFont.onChange(this._renew);
        signal.addEventListener("abort", stop);
    }
    override onQuit() {
        typing.field?.end();
        this._events?.abort();
        this._events = undefined;
        if (this.brush?.onready === this._renew) this.brush.onready = undefined;
        if (this._stage) leave(this.game.renderer.overlay.hud.scene, this._stage, theme.motion.close);
        this._stage = undefined;
        return super.onQuit();
    }
    override onResize(width: number, height: number) {
        super.onResize(width, height);
        const { hud } = this.game.renderer.overlay;
        if (this._events && hud && this._size !== hud.scene.width + " " + hud.scene.height + " " + this.brush.scale) this.rebuild();
    }
    protected rebuild() {
        typing.field?.end();
        this.attachHud(this.game.renderer.overlay.hud);
    }
    private readonly _renew = () => {
        if (!this._events) return;
        this.rebuild();
    };
    override navigateBack() {
        if (typing.field) typing.field.end();
        else if (!this.back()) super.navigateBack();
    }
    /** The HUD rests while the world is paused. Keep it going, so a widget that was just switched on has something to show. */
    override tick() {
        if (!liveHud.value || !this.game.localWorld?.paused) return;
        for (const { entry } of widgets) if (entry.visible && entry.node) entry.options.tick?.(entry.node, this.game);
        arrange();
    }
}
