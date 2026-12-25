import type WebMC from "/js/mc/WebMC";
import type RenderableWorldObject from "/js/mc/renderer/engine/RenderableWorldObject";
import type RenderableObjectAttributes from "/js/mc/renderer/engine/RenderableObjectAttributes";
import type { Feature } from "../core/feature";
import { whileOn } from "../core/moments";

// Each overlay owns one depth-tested mesh. Keep geometry local to its origin for precision.
export class Overlay {
    private mesh?: RenderableWorldObject;
    get object() { return this.mesh; }
    private texture?: object;
    private engine?: WebMC["renderer"];
    private world?: WebMC["world"];
    private shown = false;

    constructor(feature: Feature, private readonly update: (game: WebMC, overlay: Overlay) => void) {
        whileOn(feature, "tick", game => this.tick(game));
        feature.enabled.onChange(() => this.dispose());
        whileOn(feature, "left", () => this.dispose());
    }

    tick(game: WebMC) {
        if (game.world !== this.world || game.renderer !== this.engine) {
            this.dispose();
            this.engine = game.renderer;
            this.world = game.world;
        }
        if (game.renderer.overlay.hudHidden) this.hide();
        else this.update(game, this);
    }

    show(geometry: RenderableObjectAttributes, x: number, y: number, z: number, dirty = false) {
        const engine = this.engine;
        const created = !this.mesh;
        if (!this.mesh) {
            const canvas = new OffscreenCanvas(1, 1);
            const brush = canvas.getContext("2d");
            brush.fillStyle = "#ffffff";
            brush.fillRect(0, 0, 1, 1);
            this.texture = engine.loadTextureFromCanvasAsync(canvas, engine.selectionMaterial);
            this.mesh = engine.createWorldMesh(geometry, engine.selectionMaterial, this.texture, [0,0,0]);
            this.mesh.setPresentationExtent?.(32);
        } else if (dirty) {
            this.mesh.setPositions(engine, geometry.positions);
            this.mesh.setColors(engine, geometry.colors);
        }
        // Frustum culling reads the object's position separately from its view matrix.
        if (created || this.mesh.x !== x || this.mesh.y !== y || this.mesh.z !== z) {
            this.mesh.teleport(x, y, z);
            this.mesh.updateViewMatrix();
            dirty = true;
        }
        if (!this.shown) {
            engine.addToScene(this.mesh);
            this.shown = true;
        } else if (dirty) engine.redrawEntities();
    }

    hide() {
        if (this.shown) this.engine.removeFromScene(this.mesh);
        this.shown = false;
    }

    private dispose() {
        this.hide();
        if (this.mesh) this.mesh.dispose(this.engine);
        if (this.texture) this.engine.disposeTexture(this.texture);
        this.mesh = this.texture = this.engine = this.world = undefined;
    }
}
