import type WebMC from "/js/mc/WebMC";
import { whileOn } from "../core/moments";
import { feature } from "../core/feature";

export const photo = feature("photo");
let capture: WebMC | undefined, hidden = false;
function restore() {
    if (capture) capture.renderer.overlay.hudHidden = hidden;
    capture = undefined;
}
function download(blob: Blob | null) {
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "Solar-" + Date.now() + ".png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function saveFrame() {
    if (!capture) return;
    try { capture.renderer.canvasElement.toBlob(download); }
    finally { restore(); }
}
photo.enabled.onChange(restore);
photo.page.key("photo", { label: "Clean screenshot", default: "F8", onPress(instance) {
    if (!photo.on || capture || instance.currentMenu) return;
    capture = instance;
    hidden = instance.renderer.overlay.hudHidden;
    instance.renderer.overlay.hudHidden = true;
} });

whileOn(photo, "left", restore);
whileOn(photo, "frame", instance => {
    if (capture === instance) queueMicrotask(saveFrame);
});
