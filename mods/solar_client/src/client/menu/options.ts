import { mod } from "webcraft";

/** What a player can choose about the menu itself. The menu shows it in a category of its own. */
export const menuPage = mod.page("menu", { label: "General", description: "Appearance, animation and HUD editing." });
export const motion = menuPage.setting("menu_motion", {
    label: "Menu Animations", description: "Screens fade and glide. If your system asks for less movement, they stay still anyway.", default: true
});
export const gameFont = menuPage.setting("menu_game_font", { label: "Use Game Font", description: "Use the game's lettering in the Solar menu.", default: false });

export const rounded = menuPage.setting("rounded_all", { label: "Rounded Corners", default: false });
export const snapToGrid = menuPage.setting("snap", { label: "Snap HUD Elements", default: true });
export const showGuides = menuPage.setting("guides", { label: "HUD Editor Border", default: true });
export const performancePage = mod.page("performance", { label: "Performance", description: "Limit extra work done by the HUD and menu." });
export const motionEffects = performancePage.setting("menu_hover", { label: "Animate Hover Effects", default: true });
export const smoothScroll = performancePage.setting("smooth_scroll", { label: "Smooth Scrolling", default: true });
export const liveHud = performancePage.setting("live_hud", { label: "Update HUD While Paused", default: true });
export const controlsPage = mod.page("controls", { label: "Controls", description: "Choose a key to rebind it. Escape cancels." });
