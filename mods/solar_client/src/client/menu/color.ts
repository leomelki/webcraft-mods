/** "#ff8800" as hue, strength and light, each from 0 to 1. */
export function toHsv(color: string): [hue: number, strength: number, light: number] {
    const value = parseInt(color.slice(1), 16), red = value >> 16 & 255, green = value >> 8 & 255, blue = value & 255;
    const most = Math.max(red, green, blue), range = most - Math.min(red, green, blue);
    if (!range) return [0, 0, most / 255];
    const hue = most === red ? (green - blue) / range : most === green ? 2 + (blue - red) / range : 4 + (red - green) / range;
    return [(hue + 6) % 6 / 6, range / most, most / 255];
}

export function fromHsv(hue: number, strength: number, light: number) {
    const part = (shift: number) => {
        const at = (shift + hue * 6) % 6;
        return Math.round(255 * light * (1 - strength * Math.max(0, Math.min(1, at, 4 - at)))).toString(16).padStart(2, "0");
    };
    return "#" + part(5) + part(3) + part(1);
}
