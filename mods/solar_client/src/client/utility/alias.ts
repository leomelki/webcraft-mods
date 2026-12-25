import Scoreboard from "/js/mc/client/scoreboard/Scoreboard";
import { Mixin } from "webcraft";
import { feature } from "../core/feature";
import { on } from "../core/moments";

export const mask = feature("mask");
export const alias = mask.setting("alias", { label: "Alias", default: "Sunbeam", maxLength: 16 });

let playerName: string | undefined;
on("joined", game => { playerName = game.player.name; });
on("left", () => { playerName = undefined; });

@Mixin
class Names extends Scoreboard {
    override formatName(name: string, member = name) {
        return super.formatName(mask.on && name === playerName ? alias.value || "Sunbeam" : name, member);
    }
}
