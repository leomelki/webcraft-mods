import { Mixin } from "webcraft";
import { Components, ItemTooltip, ModernItemStack, type ItemStack, type Language } from "webcraft/game";
import { feature } from "../core/feature";
import { ACCENT } from "../core/theme";

export const preview = feature("preview");
@Mixin
class BoxContents extends ItemTooltip {
    static override presentation(item: ItemStack, language?: Language) {
        const base = super.presentation(item, language);
        if (!preview.on || !(item instanceof ModernItemStack) || !item.itemName.endsWith("shulker_box")) return base;
        const contents = item.get(Components.CONTAINER);
        if (!Array.isArray(contents)) return base;
        let text = "";
        for (let i = 0; i < Math.min(27, contents.length); i++) {
            const stack = contents[i];
            if (stack instanceof ModernItemStack) text += "\n" + (i + 1) + "   " + stack.displayName(language) + " x" + stack.amount;
        }
        if (!text) return base;
        return typeof base === "string" ? base + text : [...base, { text, color: ACCENT }];
    }
}
