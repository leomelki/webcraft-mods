import { button, mod, type ConfigPage, type KeyBind, type Setting } from "webcraft";
import type { SettingOptions } from "/js/mc/mods/Settings";
import { catalog, type FeatureId, type FeatureOptions } from "./catalog";

/** One part of Solar Client, with its own switch and page of settings. */
export class Feature {
    readonly page: ConfigPage;
    readonly enabled: Setting<boolean>;
    readonly settings: Setting<unknown>[] = [];
    readonly actions: { label: string; run: () => void }[] = [];
    readonly toggle: KeyBind;
    constructor(readonly id: string, readonly options: FeatureOptions) {
        this.page = mod.page(id, { label: options.label, description: options.description });
        this.enabled = this.page.setting(id + "_on", { label: "Enabled", default: options.on ?? false });
        // A nonempty sentinel cannot match the empty code sent by some input devices.
        this.toggle = mod.key("toggle_" + id, {
            label: "Toggle " + options.label, default: "Unbound",
            onPress: game => { if (!game.currentMenu) this.enabled.set(!this.on); }
        });
    }

    /** Register once for both the game's config page and Solar's drawn controls. */
    action(label: string, run: () => void) {
        this.actions.push({ label, run });
        this.page.add(() => button(label, run));
    }

    /** As cheap as a field, so it can be asked in every frame. */
    get on() { return this.enabled.value; }
    /** Setting names are shared by the whole mod, so each starts with its feature. */
    readonly setting: ConfigPage["setting"] = ((name: string, options: SettingOptions) => {
        const create = this.page.setting as (id: string, options: SettingOptions) => Setting<unknown>;
        const made = create(this.id + "_" + name, options);
        this.settings.push(made);
        return made;
    }) as ConfigPage["setting"];
}

export const features: Feature[] = [];
export function feature(id: FeatureId) {
    const made = new Feature(id, catalog[id]);
    features.push(made);
    return made;
}
