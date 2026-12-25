import NativeBlockDebris from "/js/mc/renderer/interaction/modern/BlockDebris";
import type { BlockTarget } from "/js/mc/world/BlockRaycaster";
import type { ParticleSpawn } from "/js/mc/renderer/particles/ParticleBatch";
import NativeParticleBatch from "/js/mc/renderer/particles/modern/ParticleBatch";
import type World from "/js/mc/world/World";
import { Mixin } from "webcraft";
import { feature } from "../core/feature";

const particles = feature("particles");
const share = { min: 0, max: 400, step: 10, format: (value: number) => value + "%" };
const amount = particles.setting("amount", { label: "Smoke, flames, magic and so on", default: 50, ...share });
const pieces = particles.setting("pieces", { label: "Pieces of blocks", default: 50, ...share });

let breaking = false;
/** Parts of a particle still owed. At 50% every second one appears, at 250% two and three by turns. */
let owed = 0, owedPieces = 0;

@Mixin
class BlockPieces extends NativeBlockDebris {
    override emit(x: number, y: number, z: number, state: number, target?: BlockTarget) {
        breaking = true;
        try { super.emit(x, y, z, state, target); } finally { breaking = false; }
    }
}

/** How many to show for the next particle of the game. */
function due() {
    const all = breaking ? owedPieces + pieces.value / 100 : owed + amount.value / 100, whole = Math.floor(all + 1e-6);
    if (breaking) owedPieces = all - whole;
    else owed = all - whole;
    return whole;
}

@Mixin
class ParticleAmount extends NativeParticleBatch {
    override spawn(world: World, spawn: ParticleSpawn) {
        if (!particles.on) return super.spawn(world, spawn);
        const { velocityX, velocityY, velocityZ } = spawn;
        for (let left = due(); left > 0; left--) {
            super.spawn(world, spawn);
            // The next one flies its own way.
            spawn.velocityX = velocityX * (.6 + Math.random() * .8);
            spawn.velocityY = velocityY * (.6 + Math.random() * .8);
            spawn.velocityZ = velocityZ * (.6 + Math.random() * .8);
        }
        spawn.velocityX = velocityX;
        spawn.velocityY = velocityY;
        spawn.velocityZ = velocityZ;
    }
}
