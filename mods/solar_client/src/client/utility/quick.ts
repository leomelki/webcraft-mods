import ChatHistory from "/js/mc/client/chat/ChatHistory";
import Diagnostics from "/js/mc/diagnostics/Diagnostics";
import ErrorType from "/js/mc/diagnostics/ErrorType";
import { DEEP_ACCENT } from "../core/theme";
import { feature } from "../core/feature";

export const quick = feature("quick");
export const messages = ["Comma", "Period"].map((code, index) => {
    const id = "phrase" + (index + 1);
    const message = quick.setting(id, { label: "Message " + (index + 1), default: "", maxLength: 256 });
    quick.page.key(id, { label: "Quick chat " + (index + 1), default: code, onPress(game) {
        if (!quick.on || game.currentMenu || !game.server.connected) return;
        const text = ChatHistory.outgoing(message.value, 256);
        if (!text || text.startsWith("/")) return;
        try {
            game.server.sendChatMessage(text);
            game.chat.history.rememberSent(text);
        } catch (error) {
            if (!Diagnostics.is(error, ErrorType.ThisConnectionRequiresASignedChatSession)) throw error;
            game.chat.history.add([{ text: "Quick chat not sent. Signed chat required.", color: DEEP_ACCENT }], game.ticks);
        }
    } });
    return message;
});
