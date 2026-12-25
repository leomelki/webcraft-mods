import SessionPauseMenu from "/js/mc/guis/modern/PauseMenu";
import { button, element, Mixin } from "webcraft";
import markUrl from "./assets/mark.png";
import { SolarMenu } from "./SolarMenu";

/** The mark's size on the button, in pixels of the page. */
const SIZE = 24;
/** The way to the Solar menu for everybody who does not know the key, or has no keyboard. */
@Mixin
class SolarPauseButton extends SessionPauseMenu {
    override initGui() {
        super.initGui();
        const open = button("Solar Client", () => { this._instance.currentMenu = new SolarMenu(this._instance, this); }, "Readouts, camera tools and visual options.");
        const mark = element("img");
        mark.alt = "";
        mark.width = mark.height = SIZE;
        mark.style.cssText = "margin-right:8px;vertical-align:-5px";
        mark.src = markUrl;
        open.prepend(mark);
        this._actions.append(open);
    }
}
