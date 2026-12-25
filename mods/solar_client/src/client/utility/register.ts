export { latch } from "./movement";
export { notes } from "./notes";
export { quick, messages } from "./quick";
import "./mixer";
import "./photo";
import "./tooltips";
import "./preview";
import { on } from "../core/moments";
import { connectChat } from "./chat";

on("joined", connectChat);
on("left", () => connectChat(undefined));
