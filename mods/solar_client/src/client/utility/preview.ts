import ItemTooltip from "/js/mc/client/items/ItemTooltip";
import ComponentItemStack from "/js/mc/client/items/modern/ComponentItemStack";
import type ItemStack from "/js/mc/client/items/ItemStack";
import type Language from "/js/mc/client/localization/Language";
import type GameplayRules from "/js/mc/client/GameplayRules";
import { Mixin } from "webcraft";
import { feature } from "../core/feature";
import { ACCENT } from "../core/theme";

export const preview = feature("preview");
@Mixin
class BoxContents extends ItemTooltip {
    static override presentation(item: ItemStack, language?: Language, rules?: GameplayRules) {
        const base = super.presentation(item, language, rules);
        if (!preview.on || !(item instanceof ComponentItemStack) || !item.itemName.endsWith("shulker_box")) return base;
        const contents = item.component("container");
        if (!Array.isArray(contents)) return base;
        let text = "";
        for (let i = 0; i < Math.min(27, contents.length); i++) {
            const stack = contents[i];
            if (stack instanceof ComponentItemStack) text += "\n" + (i + 1) + "   " + stack.displayNameOverride(language) + " x" + stack.amount;
        }
        if (!text) return base;
        return typeof base === "string" ? base + text : [...base, { text, color: ACCENT }];
    }
}
