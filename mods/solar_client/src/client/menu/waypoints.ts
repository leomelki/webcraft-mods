import { rgba } from "webcraft";
import { theme } from "../core/theme";
import { places, type Point, waypoints } from "../world/places";
import type { Page } from "./controls";
import { Field } from "./Field";
import { action, usable } from "./look";

const palette = ["#ff5252", "#ffae42", "#fae95f", "#57e589", "#4ed8ef", "#599fff", "#ca80ff", "#ffffff"];
const validColor = (value: string) => /^#?[0-9a-f]{6}$/i.test(value);

/** Keep the draft separate from saved waypoints until Add or Save is pressed. */
export function waypointControls({ ui, brush, width, scroll, follow }: Page): void {
    const { game } = ui, { colors, sizes: { control: height } } = theme;
    if (!game.localWorld) {
        scroll.column.add(brush.words("Open a singleplayer world to manage its waypoints.", { width, wrap: true }));
        return;
    }
    const points = waypoints(game), compact = width < 220;
    const panel = scroll.column.add(ui.column([], { layout: { width, gap: 4 } }));
    let editing: Point, deleting: Point;
    const colorWidth = Math.min(64, Math.floor(width * .38));
    const name = new Field(ui, width - colorWidth - 4, {
        label: "Waypoint name", value: "", hint: "Waypoint name", maxLength: 24, scroll
    });
    const color = new Field(ui, colorWidth, {
        label: "Marker color", value: palette[5], hint: "#RRGGBB", maxLength: 7, scroll,
        onInput: () => { swatches.redraw(); validate(); }
    });
    panel.add(ui.row([name.node, color.node], { layout: { width, gap: 4 } }));

    const swatches = panel.add(brush.draw(width, 12, () => {
        const selected = color.value.replace("#", "").toLowerCase(), step = width / palette.length;
        palette.forEach((value, i) => {
            brush.round(i * step + 1, 1, step - 2, 10, 2, rgba(value));
            if (value.slice(1) === selected) brush.ring(i * step, 0, step, 12, 2, colors.text);
        });
    }));
    usable(ui, swatches, { scroll, click: x => {
        color.value = palette[Math.min(palette.length - 1, Math.max(0, Math.floor(x * palette.length / width)))];
        swatches.redraw();
        validate();
    } });

    const axes = ["x", "y", "z"] as const;
    const axisWidth = (width - 8) / 3, coordinates = panel.add(ui.row([], { layout: { width, gap: 4 } }));
    const fields = axes.map(axis => {
        const letter = axis.toUpperCase();
        const field = new Field(ui, axisWidth - 9, {
            label: letter + " coordinate", value: "", maxLength: 11, scroll, onInput: () => validate()
        });
        coordinates.add(ui.row([
            brush.draw(9, height, () => { brush.text(letter, 1, (height - theme.fonts.textSize) / 2, { color: colors.faint }); }),
            field.node
        ], { layout: { gap: 0 } }));
        return field;
    });
    function locate(source: Pick<Point, "x" | "y" | "z">) {
        axes.forEach((axis, i) => { fields[i].value = String(Math.floor(source[axis])); });
        validate();
    }
    const gap = 4, third = (width - gap * 2) / 3;
    const buttons = panel.add(ui.group([], { layout: { width, height } }));
    const add = buttons.add(action(ui, "Add", 0, 0, third, save));
    const update = buttons.add(action(ui, "Save", 0, 0, third, save));
    buttons.add(action(ui, "Here", third + gap, 0, third, () => locate(game.player)));
    buttons.add(action(ui, "Cancel", (third + gap) * 2, 0, third, () => draft()));
    const warning = panel.add(brush.words("", { width, wrap: true, color: [1, .6, .5, 1], size: theme.fonts.smallSize }));
    const list = panel.add(ui.column([], { layout: { width, gap: 3 } }));

    function validate() {
        const invalid = fields.some(field => !/^-?\d+$/.test(field.value.trim()));
        warning.text = invalid ? "Use whole numbers for X, Y and Z." : !validColor(color.value) ? "Use a color such as #599FFF." : "";
        warning.visible = !!warning.text;
        add.enabled = update.enabled = !warning.visible;
    }
    function draft(point?: Point) {
        editing = point;
        add.visible = !editing;
        update.visible = !!editing;
        name.value = point?.name ?? "";
        color.value = point?.color ?? palette[5];
        swatches.redraw();
        locate(point ?? game.player);
        scroll.to(0, false);
    }
    function save() {
        if (!add.enabled) return;
        const [x, y, z] = fields.map(field => Number(field.value));
        points.save({
            name: name.value.trim() || editing?.name || "Point " + (points.all.length + 1),
            color: "#" + color.value.replace("#", "").toLowerCase(), x, y, z
        }, editing);
        if (!editing) places.enabled.set(true);
        deleting = undefined;
        draft();
        refresh();
    }
    function refresh() {
        while (list.children.length) list.children[0].dispose();
        if (!points.all.length) list.add(brush.words("No waypoints in this dimension.", { color: colors.faint, width, wrap: true }));
        points.all.forEach((point, index) => {
            const active = !index && places.on, confirming = deleting === point;
            const controls = compact ? width : 144, w = (controls - 6) / 3;
            const labelWidth = compact ? width : width - controls - 4;
            const row = list.add(ui.group([], { layout: { width, height: compact ? 25 + height : Math.max(23, height) } }));
            row.add(brush.draw(labelWidth, 23, () => {
                brush.round(0, 0, labelWidth, 23, 3, active ? colors.chosen : colors.rail);
                brush.round(3, 4, 2, 15, 1, rgba(point.color));
                brush.text(brush.fit(point.name, labelWidth - 12, 8), 9, 2, { size: 8 });
                const xyz = [point.x, point.y, point.z].join(", ");
                brush.text(brush.fit(xyz, labelWidth - 12, 7), 9, 13, { size: 7, color: colors.faint });
            }));
            const x = width - controls, y = compact ? 25 : Math.max(0, (23 - height) / 2);
            row.add(action(ui, active ? "Active" : "Follow", x, y, w, () => {
                points.follow(point);
                deleting = undefined;
                places.enabled.set(true);
                refresh();
            })).enabled = !active;
            row.add(action(ui, confirming ? "Cancel" : "Edit", x + w + 3, y, w, () => {
                deleting = undefined;
                if (!confirming) draft(point);
                refresh();
            }));
            row.add(action(ui, confirming ? "Confirm" : "Delete", x + 2 * (w + 3), y, w, () => {
                if (confirming) {
                    points.remove(point);
                    if (editing === point) draft();
                }
                deleting = confirming ? undefined : point;
                refresh();
            }));
        });
        scroll.by(0);
    }
    draft();
    refresh();
    let enabled = places.on;
    follow(() => {
        if (enabled !== places.on) {
            enabled = places.on;
            refresh();
        }
    });
}
