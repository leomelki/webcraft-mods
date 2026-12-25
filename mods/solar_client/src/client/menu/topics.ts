import type { ConfigPage, KeyBind, Setting } from "webcraft";
import { categories, type Category } from "../core/catalog";
import { features, type Feature } from "../core/feature";
import { widgetFor } from "../core/widget";
import { menuPage, performancePage, controlsPage } from "./options";

export interface Topic {
    readonly id: string;
    readonly options: ConfigPage["options"] & { category?: Category; keywords?: string };
    readonly page: ConfigPage;
    readonly enabled?: Setting<boolean>;
    readonly toggle?: KeyBind;
    readonly settings: readonly Setting<unknown>[];
    readonly actions?: Feature["actions"];
}
export type Group = Category | "menu";
export type Filter = "All" | "New" | "HUD" | "Server" | "Mechanic";
export type Sort = "Default" | "A-Z" | "Enabled" | "Favorites";
export const names = { ...categories, menu: "Menu" };
export const groups = Object.keys(names) as Group[];
export const groupOf = (topic: Topic): Group => topic.options.category ?? "menu";

function settingsTab(id: string, page: ConfigPage): Topic {
    return {
        id, page, options: page.options,
        get settings() { return page.entries.filter((entry): entry is Setting<unknown> => typeof entry !== "function" && "changed" in entry); }
    };
}

export const general = settingsTab("menu", menuPage);
const controls = settingsTab("controls", controlsPage);
export const settingsTabs = [general, settingsTab("performance", performancePage), controls];

/** Keys belong to the page that registered them. The Controls tab also lists them together. */
export function entriesOf(topic: Topic): (Setting<unknown> | KeyBind)[] {
    if (topic === controls) {
        const bindings: KeyBind[] = [];
        for (const { page } of [...features, ...settingsTabs]) {
            for (const entry of page.entries) {
                if (typeof entry !== "function" && "rebind" in entry) bindings.push(entry);
            }
        }
        return bindings;
    }
    return topic.page.entries.filter((entry): entry is Setting<unknown> | KeyBind =>
        typeof entry !== "function" && !("entries" in entry) && entry !== topic.enabled);
}

function matches(feature: Feature, filter: Filter): boolean {
    switch (filter) {
        case "All": return true;
        case "New": return !!feature.options.recent;
        case "Server": return !!feature.options.server;
        case "HUD": return !!widgetFor(feature.id);
        case "Mechanic": return !feature.options.server && !widgetFor(feature.id);
    }
}

// Labels are fixed after registration. Cache the strings, never the active filter or result order.
const searchText = new WeakMap<Topic, { name: string; details: string }>();
function textOf(topic: Topic) {
    const cached = searchText.get(topic);
    if (cached) return cached;
    const { label, keywords = "", description = "" } = topic.options;
    const name = (label + " " + keywords).toLowerCase();
    const fields = entriesOf(topic).map(entry => entry.options.label);
    const details = [name, description, names[groupOf(topic)], ...fields].join(" ").toLowerCase();
    const text = { name, details };
    searchText.set(topic, text);
    return text;
}

/** Match a mod name before descriptions and option labels, preserving registration order within each group. */
function search(query: string) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const primary: Topic[] = [], secondary: Topic[] = [];
    const topics: Topic[] = [...features, ...settingsTabs];
    for (const topic of topics) {
        const { name, details } = textOf(topic);
        if (words.every(word => name.includes(word))) primary.push(topic);
        else if (words.every(word => details.includes(word))) secondary.push(topic);
    }
    return primary.concat(secondary);
}

export function shownTopics(query: string, group: Group, filter: Filter | undefined, sort: Sort, pins: readonly string[]): Topic[] {
    if (query) return search(query);
    if (!filter) return group === "menu" ? [general] : features.filter(f => f.options.category === group);
    const listed = features.filter(f => matches(f, filter) &&
        (sort !== "Favorites" || pins.includes(f.id)) && (sort !== "Enabled" || f.on));
    const rank = (f: Feature) => pins.includes(f.id) ? -1 : f.options.rank ?? features.length;
    return listed.sort((a, b) => sort === "A-Z" ? a.options.label.localeCompare(b.options.label) : rank(a) - rank(b));
}
