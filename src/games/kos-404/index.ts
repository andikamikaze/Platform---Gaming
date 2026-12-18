import type { GameDefinition } from "../../engine/types";
import { Kos404Game } from "./game";
import "./style.css";

export const kos404Game: GameDefinition = {
  meta: {
    id: "kos-404",
    name: "Kos 404",
    category: "adventure",
    catLabel: "Adventure",
    description:
      "Investigasi ponsel temuan: bongkar chat, foto, dan rekaman untuk mengungkap misteri Kos 404.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pad: null,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "evidence", label: "BUKTI", initial: "0/0" },
    ],
  },
  create({ shell }) {
    return new Kos404Game(shell);
  },
};
