import { create } from "zustand";
import type { PluginManifest } from "@shared/types/vectorforge";
import { BUILTIN_PLUGINS, validatePluginCompatibility } from "@features/plugins/services/pluginRegistry";
import { platformBridge } from "@shared/lib/platformBridge";

interface PluginStoreState {
  plugins: Record<string, PluginManifest>;
  discoverDesktopPlugins: () => Promise<void>;
  togglePlugin: (id: string) => void;
  installPlugin: (manifest: PluginManifest) => void;
  removePlugin: (id: string) => void;
}

const initialMap: Record<string, PluginManifest> = {};
for (const p of BUILTIN_PLUGINS) initialMap[p.id] = p;

export const usePluginStore = create<PluginStoreState>((set) => ({
  plugins: initialMap,

  discoverDesktopPlugins: async () => {
    const discovered = await platformBridge.discoverDesktopPlugins();
    if (!discovered.length) return;
    set((state) => {
      const next = { ...state.plugins };
      for (const raw of discovered) {
        const manifest = raw as unknown as PluginManifest;
        const check = validatePluginCompatibility(manifest);
        next[manifest.id] = {
          ...manifest,
          enabled: manifest.enabled ?? true,
          compatible: check.compatible,
          compatibilityNote: check.reason,
        };
      }
      return { plugins: next };
    });
  },

  togglePlugin: (id) =>
    set((state) => ({
      plugins: {
        ...state.plugins,
        [id]: { ...state.plugins[id], enabled: !state.plugins[id].enabled },
      },
    })),

  installPlugin: (manifest) =>
    set((state) => ({
      plugins: { ...state.plugins, [manifest.id]: manifest },
    })),

  removePlugin: (id) =>
    set((state) => {
      const next = { ...state.plugins };
      delete next[id];
      return { plugins: next };
    }),
}));
