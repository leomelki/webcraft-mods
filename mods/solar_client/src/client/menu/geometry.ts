export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** Keep the navigation usable on small screens by scaling the entire panel together. */
export function menuGeometry(viewWidth: number, viewHeight: number) {
    const roomX = viewWidth - 2 * Math.min(6, viewWidth * .03);
    const roomY = viewHeight - 2 * Math.min(6, viewHeight * .03);
    const scale = Math.min(1, roomX / 426, roomY / 252);
    const width = Math.min(Math.floor(roomX / scale + 1e-6), 494);
    const height = Math.min(Math.floor(roomY / scale + 1e-6), 303);
    const x = (viewWidth - width * scale) / 2;
    const y = (viewHeight - height * scale) / 2;

    const head = 33;
    const side = Math.min(106, width * .23);
    const content = { x: side + 4, width: width - side - 12 };
    const list = { ...content, y: head + 31, height: height - head - 36 };
    const detail = { ...content, y: head + 9, height: height - head - 15 };
    return { x, y, scale, width, height, head, side, list, detail };
}
