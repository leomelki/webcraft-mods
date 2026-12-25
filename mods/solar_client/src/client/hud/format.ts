/** Keep the last formatted value even when several ticks pass between changes. */
export function cached(format: (value: number) => string) {
    let last = NaN, text = "";
    return (value: number) => {
        if (last !== value) { last = value; text = format(value); }
        return text;
    };
}
export const two = (n: number) => String(n).padStart(2, "0");
export function elapsed(seconds: number) {
    const prefix = seconds < 3600 ? "" : Math.floor(seconds / 3600) + ":";
    return prefix + two(Math.floor(seconds / 60) % 60) + ":" + two(seconds % 60);
}
export function title(id: string) {
    const name = id.replace(/^minecraft:/, "").replace(/_/g, " ");
    return name.charAt(0).toUpperCase() + name.slice(1);
}
