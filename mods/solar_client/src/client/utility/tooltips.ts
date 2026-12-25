import HudItemTooltip from "/js/mc/renderer/overlay/containers/HudItemTooltip";
import type { HudLayout } from "/js/mc/renderer/hud/HudNode";
import type ItemStack from "/js/mc/client/items/ItemStack";
import { Mixin, WrapCall } from "webcraft";
import { feature } from "../core/feature";

export const scroll = feature("scroll");
let active: HudItemTooltip | undefined, previous: ItemStack | undefined, limit = 0, offset = 0;
function wheel(event: WheelEvent) {
    if (!active?.visibleInTree || active.disposed || !limit || !event.deltaY) return;
    event.preventDefault();
    event.stopPropagation();
    offset = Math.max(0, Math.min(limit, offset + Math.sign(event.deltaY) * 20));
    active.setLayout({ y: -offset });
}
function clear() {
    window.removeEventListener("wheel", wheel, true);
    active = previous = undefined;
    offset = limit = 0;
}
scroll.enabled.onChange(clear);

@Mixin
class ScrollTip extends HudItemTooltip {
    override show(item: ItemStack, x: number, y: number, width: number, height: number, nextDisc = false) {
        if (scroll.on && (previous !== item || active !== this)) offset = 0;
        super.show(item, x, y, width, height, nextDisc);
        if (!scroll.on) return;
        const overflow = item && typeof this.layout.height === "number" ? this.layout.height - height : 0;
        if (overflow <= 0) {
            if (active === this) clear();
            return;
        }
        if (!active) window.addEventListener("wheel", wheel, { capture: true, passive: false });
        active = this;
        previous = item;
        limit = overflow;
    }
    @WrapCall(HudItemTooltip, "_place", "this.setLayout")
    solar_client_position(original: (layout: HudLayout) => HudItemTooltip, layout: HudLayout) {
        if (active === this && offset) layout.y = -offset;
        return original(layout);
    }
    override dispose() {
        if (active === this) clear();
        super.dispose();
    }
}
