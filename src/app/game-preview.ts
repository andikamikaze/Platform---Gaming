import type { RoomContext, RoomPlayer } from "../core/rooms/types";
import { leaveActiveRoom } from "../core/stores/room";
import { PhaserHost } from "../engine/PhaserHost";
import { waitForFonts } from "../engine/pixel";
import type {
  GameInstance,
  GameMenuAction,
  GameMenuData,
  GameMeta,
  MainMenuHost,
} from "../engine/types";
import { GAME_LOADERS } from "../games/registry";
import { GameShell, type GameSaveConfig, type RoomLobbyPlayer } from "../shell/GameShell";
import { standardMenuData } from "./game-menu";

/** Where the menu shown before a match comes from. */
export type MainMenuSource = "standard" | "custom" | "none";

/**
 * A game mounted in a reusable shell + Phaser host. Shared by the play route
 * and the preview workspace so both behave exactly the same.
 */
export interface GamePreview {
  id: string;
  meta: GameMeta;
  el: HTMLElement;
  shell: GameShell;
  host: PhaserHost;
  instance: GameInstance;
  menuSource: MainMenuSource;
  hasMenu(): boolean;
  isMenuOpen(): boolean;
  /** Shows the main menu (or mounts directly when the game has none). */
  mount(): void;
  /** Dismisses the menu through its primary action and starts the game. */
  start(): void;
  destroy(): void;
}

export interface GamePreviewOptions {
  onExit?: () => void;
  /** Set when the match was opened from a private room. */
  room?: RoomContext;
  /** Lets menu actions leave the game (e.g. room modes open /rooms). */
  onNavigate?: (path: string) => void;
  /** Set false to skip the menu (audit probes, tests). Defaults to true. */
  menu?: boolean;
}

function lobbyPlayers(players: RoomPlayer[]): RoomLobbyPlayer[] {
  return players.map((player) => ({
    name: player.name,
    seat: player.seat,
    role: player.role,
  }));
}

export async function createGamePreview(
  id: string,
  options: GamePreviewOptions = {},
): Promise<GamePreview | null> {
  const loader = GAME_LOADERS[id];
  if (!loader) return null;

  const definition = await loader();
  const { meta } = definition;
  const room = options.room;
  const wantsMenu = options.menu !== false && !room;
  const host = new PhaserHost();
  let instance: GameInstance | null = null;
  let hostMounted = false;
  let menuOpen = false;
  let disposed = false;

  const saveConfig: GameSaveConfig = {
    gameId: id,
    label: () => meta.name,
    saveState: () => instance?.saveState?.(),
  };

  const shell = new GameShell({
    title: meta.name,
    categoryLabel: meta.catLabel,
    hiddenInfo: meta.hiddenInfo,
    layout: meta.layouts[0] ?? "single",
    playerCount: room?.maxPlayers ?? meta.maxPlayers,
    players: Array.from({ length: room?.maxPlayers ?? meta.maxPlayers }, (_, index) => ({
      name: room?.players().find((player) => player.seat === index)?.name ?? `P${index + 1}`,
    })),
    chips: meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: meta.pad ?? null,
    orientation: meta.orientation,
    onExit: options.onExit,
    onPause: (paused) => instance?.pause?.(paused),
    onRestart: () => instance?.restart?.(),
    onHelp: () => instance?.help?.(),
    onCheats: () => instance?.cheats?.(),
    save: saveConfig,
    room: room
      ? {
          code: room.code,
          seat: room.seat,
          isHost: room.isHost,
          players: lobbyPlayers(room.players()),
          onStart: () => instance?.startRoom?.(),
          onLeave: () => {
            void leaveActiveRoom().finally(() => options.onExit?.());
          },
        }
      : null,
  });
  shell.root.dataset.game = id;

  const startHost = (): void => {
    if (hostMounted || disposed) return;
    hostMounted = true;
    const start = (): void => {
      if (disposed) return;
      const scenes = instance?.scenes ?? [];
      // DOM-first games mount their own UI into the viewport and return no
      // scenes, so Phaser should not create an idle canvas for them.
      if (scenes.length === 0) return;
      host.mount({ parent: shell.viewport, scenes, pixelArt: meta.pixelArt });
    };
    // Canvas text does not re-render when a webfont swaps in, so pixel games
    // wait for the self-hosted fonts once before the scene starts.
    if (meta.pixelArt && (instance?.scenes.length ?? 0) > 0) void waitForFonts().then(start);
    else start();
  };

  const buildMenu = (): GameMenuData | null => {
    if (!wantsMenu || !instance) return null;
    if (instance.menu) return instance.menu();
    return standardMenuData({
      meta,
      onHelp: instance.help ? () => instance?.help?.() : undefined,
      onGuide: instance.guide ? () => instance?.guide?.() : undefined,
      onRoom: options.onNavigate ? () => options.onNavigate?.("/rooms") : undefined,
      extraActions: instance.menuActions?.() ?? [],
      onStart: instance.menuStart ? () => instance?.menuStart?.() : undefined,
    });
  };

  const hideMenu = (): void => {
    shell.hideMainMenu();
    menuOpen = false;
    host.setInputEnabled(true);
  };

  const handleAction = (action: GameMenuAction): void => {
    action.onSelect?.();
    if (action.keepOpen) return;
    hideMenu();
    if (action.start !== false) startHost();
  };

  const showMenu = (): boolean => {
    if (disposed || !wantsMenu || !instance) return false;
    const data = buildMenu();
    if (!data) return false;
    shell.showMainMenu(data, { onAction: handleAction, onExit: options.onExit });
    menuOpen = true;
    host.setInputEnabled(false);
    return true;
  };

  const mainMenu: MainMenuHost = {
    show: () => {
      showMenu();
    },
    hide: () => hideMenu(),
    isOpen: () => menuOpen,
  };

  const stopPlayers = room?.onPlayers((players) => shell.setRoomPlayers(lobbyPlayers(players)));
  // Guests have no Start button, so their lobby must close when the host
  // publishes the opening state.
  const stopLobby = room?.onState(() => shell.hideRoomLobby());
  instance = definition.create(room ? { shell, room, mainMenu } : { shell, mainMenu });
  const created = instance;
  shell.setLevelNavProvider(() => instance?.cheatLevels?.() ?? null);
  if (created.loadState) saveConfig.loadState = (state) => created.loadState?.(state);
  shell.setNewGameHandler(created.newGame ? () => created.newGame?.() : null);

  const initialMenu = buildMenu();
  const menuSource: MainMenuSource = !wantsMenu
    ? "none"
    : created.menu
      ? initialMenu
        ? "custom"
        : "none"
      : "standard";
  // Custom menus often drive scene state directly (reset view, HUD), so their
  // scene is mounted first. Standard menus gate the mount entirely.
  const mountFirst = menuSource === "custom";

  const preview: GamePreview = {
    id,
    meta,
    el: shell.root,
    shell,
    host,
    instance: created,
    menuSource,
    hasMenu: () => menuSource !== "none",
    isMenuOpen: () => menuOpen,
    mount() {
      if (disposed || menuOpen) return;
      if (wantsMenu) {
        if (mountFirst) {
          startHost();
          showMenu();
          return;
        }
        if (showMenu()) return;
      }
      startHost();
    },
    start() {
      if (disposed) return;
      if (menuOpen) {
        // Go through the menu's primary action so game-specific setup
        // (continue level, mode choice) still runs.
        if (shell.pressMainMenuPrimary()) {
          if (menuOpen) hideMenu();
          startHost();
          return;
        }
        hideMenu();
      }
      startHost();
    },
    destroy() {
      disposed = true;
      hideMenu();
      stopPlayers?.();
      stopLobby?.();
      host.destroy();
      created.destroy();
      shell.destroy();
    },
  };

  return preview;
}
