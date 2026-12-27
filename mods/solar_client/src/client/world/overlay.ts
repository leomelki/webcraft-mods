import { mod } from "webcraft";
import { BlockInteractionGeometry, type GameSession, type RigidModelGeometry, type SceneLayer, type SceneObject } from "webcraft/game";
import type { Feature } from "../core/feature";
import type { Color } from "../core/theme";

/** Draw something in the world while a feature is on. Switched off, it leaves nothing behind. */
export function drawWhileOn(feature: Feature, create: (layer: SceneLayer, game: GameSession) => () => void) {
    let remove: (() => void) | undefined;
    const follow = (enabled: boolean) => {
        remove?.();
        remove = enabled ? mod.scene(feature.id, { create: (layer, game) => ({ frame: create(layer, game) }) }) : undefined;
    };
    follow(feature.on);
    feature.enabled.onChange(follow);
}

export type Box = readonly [x: number, y: number, z: number, width: number, height: number, depth: number];

/** One model from many boxes. Models that share it are drawn together. */
export function boxes(list: readonly Box[]): RigidModelGeometry {
    const cube = BlockInteractionGeometry.cube(), { positions, uvs, indexes } = cube, corners = positions.length / 3;
    const all = new Float32Array(list.length * positions.length), order = new Uint32Array(list.length * indexes.length);
    list.forEach((box, n) => {
        for (let i = 0; i < positions.length; i++) all[n * positions.length + i] = box[i % 3] + positions[i] * box[3 + i % 3];
        for (let i = 0; i < indexes.length; i++) order[n * indexes.length + i] = n * corners + indexes[i];
    });
    return { positions: all, uvs: new Float32Array(list.length * uvs.length), indexes: order };
}

/** A shape in one colour. Light and shade do not change it. */
export function flat(layer: SceneLayer, game: GameSession, shape: RigidModelGeometry, color?: Color, opacity?: number): SceneObject {
    const object = layer.object("outline", shape, game.renderer.blockTexture);
    if (color) dye(object, color, opacity);
    return object;
}
export function dye(object: SceneObject, color: Color, opacity: number) {
    object.setColorTransform([color[0], color[1], color[2], opacity, 0, 0, 0, 0]);
}
