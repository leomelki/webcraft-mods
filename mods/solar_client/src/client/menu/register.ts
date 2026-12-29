import { places } from "../world/places";
import { SolarMenu } from "./SolarMenu";
import "./pause";

export const mark = places.page.key("mark", {
    label: "Waypoints · mark or follow", default: "KeyN",
    ready: game => places.on && !!game.localWorld,
    onPress(game) {
        const menu = new SolarMenu(game);
        game.menus.open(menu);
        menu.openDirect(places);
    }
});
