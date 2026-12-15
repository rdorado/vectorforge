import type {
  DetectRegionsRequest,
  OptimizeSvgRequest,
  PromptWorkflowRequest,
  PythonPluginRunRequest,
  VectorForgeDesktopAPI,
} from "@electron-shared/ipcChannels";

declare global {
  interface Window {
    vectorforge?: VectorForgeDesktopAPI;
  }
}

export function isElectronEnvironment(): boolean {
  return Boolean(typeof window !== "undefined" && window.vectorforge?.isElectron);
}

function triggerBrowserDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const platformBridge = {
  async saveProject(suggestedName: string, jsonContent: string): Promise<string> {
    if (window.vectorforge) {
      const res = await window.vectorforge.saveProjectFile(suggestedName, jsonContent);
      return res ? `Saved to ${res.filePath}` : "Save canceled";
    }
    triggerBrowserDownload(suggestedName, jsonContent, "application/json");
    return `Downloaded ${suggestedName}`;
  },

  async saveSvg(suggestedName: string, svgContent: string): Promise<string> {
    if (window.vectorforge) {
      const res = await window.vectorforge.saveSvgFile(suggestedName, svgContent);
      return res ? `Exported to ${res.filePath}` : "Export canceled";
    }
    triggerBrowserDownload(suggestedName, svgContent, "image/svg+xml;charset=utf-8");
    return `Exported ${suggestedName}`;
  },

  async openProjectFromNativeDialog(): Promise<{ fileName: string; content: string } | null> {
    if (window.vectorforge) {
      return window.vectorforge.openProjectFile();
    }
    return null;
  },

  async importImageFromNativeDialog(): Promise<{ fileName: string; dataUrl: string } | null> {
    if (window.vectorforge) {
      return window.vectorforge.importImageFile();
    }
    return null;
  },

  async getAppInfo(): Promise<{ runtime: "Electron Desktop" | "Web Preview"; version: string; platform: string; pluginsDir: string }> {
    if (window.vectorforge) {
      const info = await window.vectorforge.getAppInfo();
      return { runtime: "Electron Desktop", ...info };
    }
    return {
      runtime: "Web Preview",
      version: "1.0.0",
      platform: typeof navigator !== "undefined" ? navigator.platform : "browser",
      pluginsDir: "~/.vectorforge/plugins (Electron desktop only)",
    };
  },

  async closeWindow(): Promise<boolean> {
    if (window.vectorforge) {
      await window.vectorforge.closeWindow();
      return true;
    }
    return false;
  },

  async discoverDesktopPlugins(): Promise<Array<Record<string, unknown>>> {
    if (window.vectorforge) {
      return window.vectorforge.discoverDesktopPlugins();
    }
    return [];
  },

  async runPythonPlugin(req: PythonPluginRunRequest): Promise<Record<string, unknown> | null> {
    if (window.vectorforge) {
      return window.vectorforge.runPythonPlugin(req);
    }
    return null;
  },

  async detectRegions(req: DetectRegionsRequest): Promise<unknown> {
    if (window.vectorforge) {
      return window.vectorforge.aiDetectRegions(req);
    }
    const res = await fetch("/api/ai/detect-regions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Region detection failed");
    return data;
  },

  async promptWorkflow(req: PromptWorkflowRequest): Promise<unknown> {
    if (window.vectorforge) {
      return window.vectorforge.aiPromptWorkflow(req);
    }
    const res = await fetch("/api/ai/prompt-workflow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "AI workflow failed");
    return data;
  },

  async optimizeSvg(req: OptimizeSvgRequest): Promise<unknown> {
    if (window.vectorforge) {
      return window.vectorforge.aiOptimizeSvg(req);
    }
    const res = await fetch("/api/ai/optimize-svg", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "SVG optimization failed");
    return data;
  },
};
