import { CameraView } from "/js/mc/client/GameSettings";
import { feature } from "../core/feature";
import { whileOn } from "../core/moments";
import { Hold, sticky } from "./hold";
import { turn } from "./turn";
import { borrowView } from "./view";

const quick = feature("quicklook");
const once = sticky(quick);
const glance = (name: string, label: string, code: string, view: CameraView): Hold => {
    const key: Hold = new Hold(quick, name, label, code, once, game => borrowView(game, view, key));
    return key;
};
const shoulderKey = glance("look_back", "Look over your shoulder", "KeyX", CameraView.FIRST_PERSON);
glance("look_behind", "See yourself from behind", "KeyB", CameraView.THIRD_PERSON);
glance("look_front", "See yourself from the front", "KeyG", CameraView.REVERSE_THIRD_PERSON);

whileOn(quick, "frame", () => { turn.back = shoulderKey.active ? 180 : 0; });
quick.enabled.onChange(() => { turn.back = 0; });
