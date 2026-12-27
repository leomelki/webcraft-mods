import type { SceneObject, SceneRenderer } from "webcraft/game";
import type { TestContext } from "webcraft/test";

/** What a feature draws in the world now. Undefined while it is off. */
export function drawnBy(t: TestContext, feature: string) {
    const layer = (t.game.renderer as unknown as SceneRenderer)["_passes"]?.["_layers"].find(one => one.entry.name === "solar_client:" + feature);
    return layer?.["_owned"] as SceneObject[] | undefined;
}
export const shownBy = (t: TestContext, feature: string) => drawnBy(t, feature)?.filter(object => object.shown) ?? [];
/** Where it is, its size, and its colour with the opacity. */
export const placeOf = (object: SceneObject) => [...object["_position"]];
export const sizeOf = (object: SceneObject) => [...object["_scale"]];
/** The place in the table of objects is the same for all. */
export const colorOf = (object: SceneObject) => [...object["_numbers"].subarray(20, 24)];
