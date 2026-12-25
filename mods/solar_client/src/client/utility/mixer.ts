import type WebMC from "/js/mc/WebMC";
import { on } from "../core/moments";
import { feature } from "../core/feature";

const mixer = feature("mixer");
let game: WebMC | undefined;
const gains = ["Music", "Records", "Weather", "Blocks", "Hostile mobs", "Friendly mobs", "Players", "Ambient", "Voice"]
    .map((label, index) => mixer.setting("source" + index, { label, default: 100, min: 0, max: 100, format: value => value + "%" }));
function applyVolumes() {
    const sounds = game?.server.presentation?.sounds;
    if (sounds) gains.forEach((value, i) => sounds.setVolume(i + 1, mixer.on ? value.value / 100 : 1));
}
mixer.enabled.onChange(applyVolumes);
for (const gain of gains) gain.onChange(() => { if (mixer.on) applyVolumes(); });

on("joined", instance => {
    game = instance;
    if (mixer.on) applyVolumes();
});
on("left", () => { game = undefined; });
