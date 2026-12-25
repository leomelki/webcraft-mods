import { mod } from "webcraft";

/** 0 keeps the view still. 100 is the normal game. */
export const strength = mod.setting("strength", {
    label: "Movement zoom", description: "How much sprinting and slowing down change your field of view.",
    default: 0, min: 0, max: 100, step: 5, format: value => value + "%"
});
