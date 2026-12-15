import { create } from "zustand";
import type {
  ActiveCanvasTool,
  CanvasViewMode,
  CompositionScope,
  ThemeMode,
} from "@shared/types/vectorforge";

interface WorkspaceStoreState {
  theme: ThemeMode;
  selectedImageNodeId: string;
  selectedGraphNodeId: string | null;
  viewMode: CanvasViewMode;
  activeTool: ActiveCanvasTool;
  scope: CompositionScope;
  showPluginsModal: boolean;
  showArchitectureModal: boolean;
  showAboutModal: boolean;
  toastMsg: string | null;

  toggleTheme: () => void;
  setSelectedImageNodeId: (id: string) => void;
  setSelectedGraphNodeId: (id: string | null) => void;
  setViewMode: (mode: CanvasViewMode) => void;
  setActiveTool: (tool: ActiveCanvasTool) => void;
  setScope: (scope: CompositionScope) => void;
  setShowPluginsModal: (open: boolean) => void;
  setShowArchitectureModal: (open: boolean) => void;
  setShowAboutModal: (open: boolean) => void;
  notify: (msg: string) => void;
}

let toastTimer: number | undefined;

export const useWorkspaceStore = create<WorkspaceStoreState>((set) => ({
  theme: "dark",
  selectedImageNodeId: "img-root",
  selectedGraphNodeId: null,
  viewMode: "overlay",
  activeTool: "select",
  scope: "composite",
  showPluginsModal: false,
  showArchitectureModal: false,
  showAboutModal: false,
  toastMsg: null,

  toggleTheme: () =>
    set((state) => {
      const nextTheme: ThemeMode = state.theme === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", nextTheme);
      return { theme: nextTheme };
    }),

  setSelectedImageNodeId: (id) => set({ selectedImageNodeId: id }),
  setSelectedGraphNodeId: (id) => set({ selectedGraphNodeId: id }),
  setViewMode: (viewMode) => set({ viewMode }),
  setActiveTool: (activeTool) => set({ activeTool }),
  setScope: (scope) => set({ scope }),
  setShowPluginsModal: (showPluginsModal) => set({ showPluginsModal }),
  setShowArchitectureModal: (showArchitectureModal) => set({ showArchitectureModal }),
  setShowAboutModal: (showAboutModal) => set({ showAboutModal }),

  notify: (msg) => {
    if (toastTimer) window.clearTimeout(toastTimer);
    set({ toastMsg: msg });
    toastTimer = window.setTimeout(() => {
      set((s) => (s.toastMsg === msg ? { toastMsg: null } : s));
    }, 3200);
  },
}));
