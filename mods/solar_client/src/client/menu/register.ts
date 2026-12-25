import { places } from "../world/places";
import { SolarMenu } from "./SolarMenu";
import "./pause";

export const mark = places.page.key("mark", {
    label: "Waypoints · mark or follow", default: "KeyN",
    onPress(game) {
        if (!places.on || !game.localWorld || game.currentMenu) return;
        const menu = new SolarMenu(game);
        game.currentMenu = menu;
        menu.openDirect(places);
    }
});
