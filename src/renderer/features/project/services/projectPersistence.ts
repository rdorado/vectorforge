import type { VForgeProject } from "@shared/types/vectorforge";

const STORAGE_KEY = "vectorforge_active_project_v1";

export const projectPersistence = {
  loadLocalProject(): VForgeProject | null {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as VForgeProject;
      if (parsed && parsed.imageNodes && parsed.rootImageNodeId) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  },

  saveLocalProject(project: VForgeProject): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore quota exceeded for large embedded rasters
    }
  },
};
