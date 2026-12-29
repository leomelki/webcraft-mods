import { Mixin } from "webcraft";
import { AudioEngine, type GameSession, SoundCategory } from "webcraft/game";
import { on } from "../core/moments";
import { feature } from "../core/feature";

const mixer = feature("mixer");
/** The groups of the game, and the option that holds the volume of each. */
const groups = [
    ["Music", SoundCategory.MUSIC, "musicVolume"], ["Records", SoundCategory.RECORDS, "recordVolume"],
    ["Weather", SoundCategory.WEATHER, "weatherVolume"], ["Blocks", SoundCategory.BLOCKS, "blockVolume"],
    ["Hostile mobs", SoundCategory.HOSTILE, "hostileVolume"], ["Friendly mobs", SoundCategory.NEUTRAL, "neutralVolume"],
    ["Players", SoundCategory.PLAYERS, "playerVolume"], ["Ambient", SoundCategory.AMBIENT, "ambientVolume"],
    ["Voice", SoundCategory.VOICE, "voiceVolume"]
] as const;
const shares = new Map(groups.map(([label, category], index) => [category, mixer.setting("source" + index, {
    label, default: 100, min: 0, max: 100, format: value => value + "%"
})]));

@Mixin
class Mixed extends AudioEngine {
    /** A share of what the player chose in the options of the game. */
    override setVolume(category: SoundCategory, volume: number) {
        super.setVolume(category, mixer.on ? volume * (shares.get(category as typeof groups[number][1])?.value ?? 100) / 100 : volume);
    }
}

let playing: GameSession | undefined;
function applyVolumes() {
    if (playing) for (const [, category, option] of groups) playing.audio.setVolume(category, playing.configuration.options[option]);
}
on("joined", game => {
    playing = game;
    applyVolumes();
});
on("left", () => { playing = undefined; });
for (const setting of [mixer.enabled, ...shares.values()]) setting.onChange(applyVolumes);
