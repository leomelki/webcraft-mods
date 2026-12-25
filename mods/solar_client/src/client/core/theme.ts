/** Shared palette for the HUD and menu. Channels are normalized for the renderer. */
export type Color = readonly [red: number, green: number, blue: number, alpha: number];

function rgb(value: number, alpha = 255): Color {
    return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, alpha / 255];
}

export const HUD_BACKGROUND = rgb(0x000000, 0x60);
export const HUD_TEXT = rgb(0xffffff);
export const ACCENT = rgb(0xb5dbff);
export const DEEP_ACCENT = rgb(0x558bda);

export interface Transition {
    readonly ms: number;
    readonly curve: (share: number) => number;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

export const theme = {
    colors: {
        sheet: rgb(0x141519, 0xb8),
        rail: rgb(0x000000, 0x39),
        raised: rgb(0x35373d, 0x55),
        field: rgb(0x535762, 0x80),
        text: HUD_TEXT,
        faint: rgb(0xdbdce0),
        accent: ACCENT,
        accentDeep: DEEP_ACCENT,
        edge: rgb(0xffffff, 0x35),
        hover: rgb(0xffffff, 0x17),
        chosen: rgb(0xffffff, 0x21),
        button: rgb(0x404043, 0x88),
        buttonOver: rgb(0x636368, 0xb0),
        buttonOff: rgb(0x404043, 0x88 * .45),
        knobOn: HUD_TEXT,
        switchOn: rgb(0x208d55, 0xf2),
        switchOff: rgb(0xb83546, 0xf2),
        shadow: rgb(0x000000, 0xa6),
        dim: rgb(0x000000, 0x26),
        editorDim: rgb(0x000000, 0x1c)
    },
    fonts: { textWeight: 340, titleWeight: 750, textSize: 8, smallSize: 7 },
    shape: { panelRadius: 4, controlRadius: 3, rowRadius: 5, border: 1, shadow: 3 },
    sizes: {
        icon: 16, settingsHeader: 22, row: 28, rowSmall: 19, rowGap: 1,
        cardWidth: 98, cardHeight: 113, cardGap: 6, padding: 8, control: 16,
        footer: 26, scrollbar: 4, switchWidth: 30, switchHeight: 10
    },
    motion: {
        open: { ms: 160, curve: easeOut },
        close: { ms: 110, curve: easeOut },
        category: { ms: 140, curve: easeOut },
        page: { ms: 140, curve: easeOut },
        switch: { ms: 130, curve: easeInOut },
        hover: { ms: 100, curve: easeOut },
        scroll: { ms: 180, curve: easeOut }
    }
} as const;
