import type { Place } from "../core/layout";

/** A widget as it is on the window, in GUI pixels. */
export interface Box {
    left: number; top: number; width: number; height: number;
    /** Only the editor shows it here, so nothing lines up with it. */
    ghost: boolean;
}

/** How close an edge has to be to be pulled, how far widgets stay from the window's edge, and from each other. */
const REACH = 4, MARGIN = 4, GAP = 3;

/** Where the box snaps to along one direction, and the line that it met. `line` is NaN when there was none. */
export const snapped = { at: 0, line: NaN };
/** Pull a box of this size to the window's edges and centre, and to the other boxes. */
export function snap(from: number, size: number, span: number, others: readonly Box[], self: Box, across: "left" | "top") {
    const long = across === "left" ? "width" : "height";
    let best = REACH + 0.01;
    snapped.at = from;
    snapped.line = NaN;
    const pull = (at: number, line: number) => {
        const far = Math.abs(at - from);
        if (far >= best) return;
        best = far;
        snapped.at = at;
        snapped.line = line;
    };
    // The first of two lines that are equally close wins, so the window comes before other widgets.
    pull((span - size) / 2, span / 2);
    pull(MARGIN, MARGIN);
    pull(span - MARGIN - size, span - MARGIN);
    pull(0, 0);
    pull(span - size, span);
    for (const other of others) {
        if (other === self || other.ghost) continue;
        const start = other[across], end = start + other[long];
        pull(start, start);
        pull(end - size, end);
        pull(end + GAP, end + GAP);
        pull(start - GAP - size, start - GAP);
        pull((start + end - size) / 2, (start + end) / 2);
    }
}

const third = (middle: number, span: number) => middle < span / 3 ? 0 : middle > span * 2 / 3 ? 1 : 0.5;
const inside = (from: number, size: number, span: number) => Math.max(0, Math.min(span - size, from));

/** The place that puts a box here. It holds on to the nearest third of the window, so it stays there when the window changes its size. */
export function placeOf(left: number, top: number, width: number, height: number, scale: number, windowWidth: number, windowHeight: number): Place {
    left = inside(left, width, windowWidth);
    top = inside(top, height, windowHeight);
    const ax = third(left + width / 2, windowWidth), ay = third(top + height / 2, windowHeight);
    return { ax, ay, x: Math.round(left + (width - windowWidth) * ax), y: Math.round(top + (height - windowHeight) * ay), scale };
}
