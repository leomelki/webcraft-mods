import text from "./assets/roboto-latin.woff2";
import title from "./assets/raleway-latin.woff2";

export const families = {
    text: '"Solar Text", system-ui, sans-serif',
    title: '"Solar Display", system-ui, sans-serif'
};

async function register(name: string, url: string) {
    try {
        const face = new FontFace(name, 'url("' + url + '")', { weight: "100 900" });
        document.fonts.add(await face.load());
    } catch (error) {
        console.warn("[solar_client] Using the system font for " + name, error);
    }
}

// One registration per document, shared across HUD rebuilds and world changes.
let ready: Promise<void[]> | undefined;
export function loadFonts() {
    return ready ??= Promise.all([register("Solar Text", text), register("Solar Display", title)]);
}
