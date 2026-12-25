import DroppedItemGeometry from "/js/mc/renderer/world/DroppedItemGeometry";
import type JSONItemModel from "/js/mc/textures/model/JSONItemModel";
import { Mixin } from "webcraft";
import { feature } from "../core/feature";
import { playing } from "./playing";

const items = feature("item_size");
const size = items.setting("size", { label: "Size", default: 170, min: 50, max: 400, step: 10, format: value => value + "%" });

@Mixin
class ItemSize extends DroppedItemGeometry {
    constructor(model: JSONItemModel) {
        super(model);
        if (!items.on) return;
        const scale = size.value / 100, { positions } = this.geometry;
        for (let i = 0; i < positions.length; i++) positions[i] *= scale;
        const shape = this as { radius: number; lift: number; depthSpacing: number };
        // The copies in a stack keep their distance, so a small item needs the same room around it.
        shape.radius *= Math.max(1, scale);
        shape.lift *= scale;
        shape.depthSpacing *= scale;
    }
}
for (const setting of [items.enabled, size]) setting.onChange(() => { playing?.world.worldRenderer.droppedItems.reloadResources(); });
