import { mod } from "webcraft";
import { features } from "../core/feature";
import { isKey, isSetting } from "../core/keys";
import { type Place } from "../core/layout";
import { restoreLayout, widgets } from "../core/widget";
import { drawing, restoreDrawing } from "../visuals/crosshair";
import { controlsPage, menuPage, performancePage } from "./options";

const pins = (value: unknown): string[] => Array.isArray(value) ? value.filter(id => typeof id === "string") : [];
export const favorites = mod.stored<string[]>("favorites", []);
favorites.value = pins(favorites.value);
type Snapshot = {
    settings: Record<string, unknown>;
    bindings: Record<string, string>;
    places: Record<string, Place>;
    pins: string[];
    crosshair: string;
};
type Profile = { name: string; snapshot?: Snapshot; preset?: string };
const initial = ["Default", "Arena PvP", "Hypixel Skyblock", "UHC"].map(name => ({ name, preset: name }));
const library = mod.stored<{ active: number; profiles: Profile[] }>("profiles", { active: 0, profiles: initial });
export const MAX_PROFILES = 32;

// Local storage may have been cleared or edited independently of the live settings.
const stored = library.value;
if (!Array.isArray(stored?.profiles) || !stored.profiles.length ||
    !stored.profiles.every(profile => typeof profile?.name === "string" && profile.name.trim())) {
    library.value = { active: 0, profiles: initial };
} else if (!Number.isInteger(stored.active) || !stored.profiles[stored.active]) {
    stored.active = 0;
}
export const profiles = library.value;

const entries = () => [...features.map(feature => feature.page), menuPage, performancePage, controlsPage].flatMap(page => page.entries);
const allSettings = () => entries().filter(isSetting);
const allKeys = () => [...features.map(feature => feature.toggle), ...entries().filter(isKey)];

// The live settings already persist individually. Freeze them only when leaving a profile.
function capture(): Snapshot {
    return {
        settings: Object.fromEntries(allSettings().filter(s => s.changed).map(s => [s.id, s.value])),
        bindings: Object.fromEntries(allKeys().filter(k => k.changed).map(k => [k.id, k.binding])),
        places: Object.fromEntries(widgets.filter(w => w.moved).map(w => [w.feature.id, { ...w.place }])),
        pins: [...favorites.value],
        crosshair: drawing()
    };
}

// Overrides for the subset of the installed presets that Solar implements.
const presets: Record<string, Record<string, boolean>> = {
    "Arena PvP": { cps_on: true, cps_both: true, keys_on: true, ping_on: true, scroll_on: true, position_on: false },
    "Hypixel Skyblock": { fps_on: true, position_on: false, ping_on: true, scroll_on: true, particles_on: true, outline_on: true, fog_on: true, shake_on: true },
    UHC: { fps_on: true, scroll_on: true }
};

export function switchProfile(index: number) {
    const next = profiles.profiles[index];
    if (!next || index === profiles.active) return;
    profiles.profiles[profiles.active].snapshot = capture();
    profiles.active = index;
    library.save();
    const snapshot = next.snapshot, preset = snapshot ? undefined : presets[next.preset];
    for (const setting of allSettings()) {
        const id = setting.id.slice(mod.id.length + 1);
        setting.set(snapshot?.settings?.[setting.id] ?? preset?.[id] ?? setting.options.default);
    }
    for (const key of allKeys()) {
        const binding = snapshot?.bindings?.[key.id];
        if (typeof binding === "string" && binding) key.binding = binding;
        else key.reset();
    }
    restoreLayout(snapshot?.places);
    favorites.value = pins(snapshot?.pins);
    favorites.save();
    restoreDrawing(snapshot?.crosshair);
}

export function nameProfile(name: string, index = profiles.profiles.length) {
    name = name.trim();
    const list = profiles.profiles;
    if (!name || name.length > 24 || !Number.isInteger(index) || index < 0 || index > list.length || index >= MAX_PROFILES ||
        list.some((p, i) => i !== index && p.name.toLowerCase() === name.toLowerCase())) return false;
    if (index === list.length) {
        list[profiles.active].snapshot = capture();
        list.push({ name });
        profiles.active = index;
    } else list[index].name = name;
    library.save();
    return true;
}

export function deleteProfile(index: number) {
    if (index <= 0 || !profiles.profiles[index]) return;
    if (profiles.active === index) switchProfile(0);
    profiles.profiles.splice(index, 1);
    if (profiles.active > index) profiles.active--;
    library.save();
}
