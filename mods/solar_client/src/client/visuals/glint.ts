import InGameHud from "/js/mc/renderer/overlay/InGameHud";
import type { HudRegion } from "/js/mc/renderer/hud/HudTexture";
import EquipmentTextures from "/js/mc/renderer/world/EquipmentTextures";
import ImageDecoder from "/js/mc/textures/image/ImageDecoder";
import { Mixin, rgba, WrapCall } from "webcraft";
import { feature } from "../core/feature";
import { playing } from "./playing";

const glint = feature("glint");
const color = glint.setting("color", { label: "Colour", default: "#ffb03a", color: true });
const strength = glint.setting("strength", {
    label: "Strength", default: 100, min: 0, max: 300, step: 10, format: value => value + "%"
});

const PICTURE = "textures/misc/enchanted_item_glint.png";
/** The renderers multiply the picture with this violet. The new colours cancel it out. */
const VIOLET = [.5, .25, .8];

/** The same picture in the chosen colour. */
async function dyed(picture: Blob): Promise<Blob> {
    if (!glint.on) return picture;
    const image = await createImageBitmap(picture), canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    image.close();
    const all = context.getImageData(0, 0, canvas.width, canvas.height), { data } = all;
    const share = VIOLET.map((part, i) => (rgba(color.value)[i] as number) / part);
    const most = Math.max(...share, .001), gain = strength.value / 100;
    for (let i = 0; i < data.length; i += 4) {
        const light = Math.max(data[i], data[i + 1], data[i + 2]) * gain;
        for (let part = 0; part < 3; part++) data[i + part] = light * share[part] / most;
    }
    context.putImageData(all, 0, 0);
    return canvas.convertToBlob();
}

@Mixin
class GlintOnIcons extends InGameHud {
    // The first picture that the HUD loads for itself is the glint.
    @WrapCall(InGameHud, "init", "this._loadTexture", { nth: 1, of: 2 })
    async solar_glint(original: (picture: Blob, repeat?: boolean) => Promise<HudRegion>, picture: Blob, repeat?: boolean) {
        return original(await dyed(picture), repeat);
    }
    async solar_dye() {
        const picture = await dyed(this._instance.globalPack.neededFilesManager.getCachedFile(PICTURE));
        const image = await ImageDecoder.bitmap(picture, this._factory.sourceImageCoordinates ? ImageDecoder.SOURCE_PIXELS : undefined);
        if (!this._disposed && this._glint) this._factory.uploadTexture(this._glint.texture, image, 0, 0);
        image.close();
    }
}

@Mixin
class GlintOnArmour extends EquipmentTextures {
    override async _blob(path: string, palette?: string) {
        const picture = await super._blob(path, palette);
        return picture && path === PICTURE ? dyed(picture) : picture;
    }
}

let waiting = 0;
/** A slider changes many times in a row. Renew the pictures once it rests. */
function renew() {
    clearTimeout(waiting);
    waiting = window.setTimeout(() => {
        void (playing?.renderer.overlay.hud as GlintOnIcons | undefined)?.solar_dye();
        playing?.world.worldRenderer.equipment.reloadResources();
    }, 150);
}
for (const setting of [glint.enabled, color, strength]) setting.onChange(renew);
