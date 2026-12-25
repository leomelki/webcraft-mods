import type HudScene from "/js/mc/renderer/hud/HudScene";
import type { HudNode } from "webcraft";
import { theme, type Transition } from "../core/theme";
import { motion, motionEffects } from "./options";

const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
const moving = () => motion.value && !calm?.matches;
/** A widget that cannot be seen at all takes no clicks. So one that appears starts with a trace, and can be used at once. */
const TRACE = 0.02;

/**
 * A number on its way to another one. Only what is seen waits for it: what the player did counts at once.
 * It runs with the game's pictures while it is on its way, and costs nothing when it has arrived.
 */
export class Glide {
    private _from: number;
    private _to: number;
    private _by: Transition;
    private _stop?: () => void;
    constructor(private readonly _scene: HudScene, private readonly _node: HudNode, public value: number, private readonly _show: (value: number) => void) {
        this._from = this._to = value;
    }
    to(goal: number, by: Transition) {
        if (goal === this._to) return;
        if (!by.ms || !moving() || this._node.disposed || (by === theme.motion.hover && !motionEffects.value)) { this.jump(goal); return; }
        this._stop?.();
        this._to = goal;
        this._from = this.value;
        this._by = by;
        this._stop = this._scene.animate(this._node, this._step);
    }
    /** Be there at once. */
    jump(goal: number) {
        this._stop?.();
        this._stop = undefined;
        this._to = goal;
        this.value = goal;
        if (!this._node.disposed) this._show(goal);
    }
    private readonly _step = (ms: number) => {
        const share = Math.min(1, ms / this._by.ms);
        this.value = share === 1 ? this._to : this._from + (this._to - this._from) * this._by.curve(share);
        this._show(this.value);
        return share < 1;
    };
}

/** Lets a widget fade in and slide its last few pixels, as often as it is asked to. */
export class Entrance {
    private readonly _glide: Glide;
    private _x = 0;
    private _y = 0;
    constructor(scene: HudScene, node: HudNode) {
        const { x = 0, y = 0 } = node.layout;
        this._glide = new Glide(scene, node, 1, share => {
            node.opacity = Math.max(TRACE, share);
            if (this._x || this._y) node.setLayout({ x: x + this._x * (1 - share), y: y + this._y * (1 - share) });
        });
    }
    play(by: Transition, x = 0, y = 0) {
        if (!by.ms || !moving()) return;
        this._x = x;
        this._y = y;
        this._glide.jump(0);
        this._glide.to(1, by);
    }
}

/** Take a widget out of its screen and let it fade away over the game, which goes on meanwhile. It hears no clicks any more. */
export function leave(scene: HudScene, node: HudNode, by: Transition) {
    if (!by.ms || !moving() || node.disposed) return;
    const quiet = (one: HudNode) => {
        one.onPointer = one.onPointerMove = undefined;
        for (const child of one.children) quiet(child);
    };
    quiet(node);
    scene.root.add(node);
    const from = node.opacity;
    scene.animate(node, ms => {
        const share = Math.min(1, ms / by.ms);
        node.opacity = from * (1 - by.curve(share));
        if (share === 1) node.dispose();
        return share < 1;
    });
}
