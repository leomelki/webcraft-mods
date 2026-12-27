import { Mixin, WrapCall } from "webcraft";
import { EnvironmentAttributes, EnvironmentState, FogFrame, SkyFrame, WeatherRenderer, WorldClocks, WorldEnvironment, type FogView } from "webcraft/game";
import { feature } from "../core/feature";

const time = feature("time");
const hour = time.setting("hour", {
    label: "Time", default: 12, min: 0, max: 23.75, step: .25,
    format: value => Math.floor(value) + ":" + String(value % 1 * 60).padStart(2, "0")
});
const moon = time.setting("moon", {
    label: "Moon", default: "real", choices: { real: "As it is", full: "Full", half: "Half", new: "New" }
});
const weather = feature("weather");
const sky = weather.setting("sky", {
    label: "Weather", default: "clear", choices: { clear: "Clear", rain: "Rain or snow", storm: "Thunderstorm" }
});

/** True only while the game works out a picture. Everything that decides something then still sees the real world. */
let drawing = false;

const DAY = 24000n, DAYS = { real: 0n, full: 0n, half: 2n, new: 4n } as const;
let real = -1n, shown = 0n;
const renew = () => { real = -1n; };
hour.onChange(renew);
moon.onChange(renew);

@Mixin
class DrawnTime extends WorldClocks {
    override totalTicks(name: string) {
        const ticks = super.totalTicks(name);
        if (!drawing || !time.on || name !== "minecraft:overworld") return ticks;
        if (ticks !== real) {
            real = ticks;
            // The game's day begins at six in the morning.
            shown = (moon.value === "real" ? ticks / DAY : DAYS[moon.value]) * DAY + BigInt(Math.round((hour.value + 18) % 24 * 1000));
        }
        return shown;
    }
}

const rain = () => sky.value === "clear" ? 0 : 1, thunder = () => sky.value === "storm" ? 1 : 0;

@Mixin
class DrawnWeather extends WorldEnvironment {
    override get rainStrength() { return drawing && weather.on && changeable(this) ? rain() : super.rainStrength; }
    override get thunderStrength() { return drawing && weather.on && changeable(this) ? thunder() : super.thunderStrength; }
}
/** The Nether and the End have no weather, so they get none. */
const changeable = (environment: WorldEnvironment) =>
    environment instanceof WorldEnvironment && environment.prepared && environment.canHaveWeather;

type Value = ReturnType<EnvironmentAttributes["value"]>;
type Attribute = Parameters<EnvironmentAttributes["_timed"]>[0];
@Mixin
class DrawnColors extends EnvironmentAttributes {
    // The colours of sky, fog and light for the camera, worked out once in each tick. Rules use valueAt and dimensionValue instead.
    @WrapCall(EnvironmentAttributes, "value", "this._timed")
    solar_drawn(original: (attribute: Attribute, value: Value) => Value, attribute: Attribute, value: Value) {
        if (!time.on && !weather.on) return original(attribute, value);
        const { _rain, _thunder } = this, before = drawing;
        drawing = true;
        if (weather.on && this._hasWeather) { this._rain = rain(); this._thunder = thunder(); }
        try { return original(attribute, value); } finally {
            drawing = before;
            this._rain = _rain;
            this._thunder = _thunder;
        }
    }
}

// These read the weather themselves while they draw.
@Mixin
class DrawnFog extends FogFrame {
    override update(environment: WorldEnvironment, view: FogView) {
        const before = drawing;
        drawing = weather.on;
        try { super.update(environment, view); } finally { drawing = before; }
    }
}
@Mixin
class DrawnSky extends SkyFrame {
    override update(environment: WorldEnvironment, dimension: number, biome: number, partialTicks: number, flash: number) {
        const before = drawing;
        drawing = weather.on;
        try { super.update(environment, dimension, biome, partialTicks, flash); } finally { drawing = before; }
    }
}
@Mixin
class DrawnVisuals extends EnvironmentState {
    override update(partialTicks: number, now?: number) {
        const before = drawing;
        drawing = weather.on;
        try { super.update(partialTicks, now); } finally { drawing = before; }
    }
}
@Mixin
class DrawnRain extends WeatherRenderer {
    override render(partialTicks: number) {
        const before = drawing;
        drawing = weather.on;
        try { super.render(partialTicks); } finally { drawing = before; }
    }
    override update() {
        const before = drawing;
        drawing = weather.on;
        try { super.update(); } finally { drawing = before; }
    }
}
