import { contextBridge, ipcRenderer } from "electron";
import type {
  DetectRegionsRequest,
  IPC_CHANNELS as IPC_CHANNELS_TYPE,
  OptimizeSvgRequest,
  PromptWorkflowRequest,
  PythonPluginRunRequest,
  VectorForgeDesktopAPI,
} from "../shared/ipcChannels.js";

// Keep channel literals self-contained in the sandboxed CommonJS preload bundle
// while enforcing exact parity with IPC_CHANNELS at compile time.
const CHANNELS: typeof IPC_CHANNELS_TYPE = {
  PROJECT_OPEN_DIALOG: "vf:project:open-dialog",
  PROJECT_SAVE_DIALOG: "vf:project:save-dialog",
  EXPORT_SVG_DIALOG: "vf:export:svg-dialog",
  IMPORT_IMAGE_DIALOG: "vf:import:image-dialog",
  PLUGINS_DISCOVER: "vf:plugins:discover",
  PLUGINS_RUN_PYTHON: "vf:plugins:run-python",
  AI_DETECT_REGIONS: "vf:ai:detect-regions",
  AI_PROMPT_WORKFLOW: "vf:ai:prompt-workflow",
  AI_OPTIMIZE_SVG: "vf:ai:optimize-svg",
  APP_GET_INFO: "vf:app:get-info",
  APP_CLOSE_WINDOW: "vf:app:close-window",
};

const desktopApi: VectorForgeDesktopAPI = {
  isElectron: true,
  getAppInfo: () =>
    ipcRenderer.invoke(CHANNELS.APP_GET_INFO) as Promise<{
      version: string;
      platform: string;
      pluginsDir: string;
    }>,
  closeWindow: () => ipcRenderer.invoke(CHANNELS.APP_CLOSE_WINDOW) as Promise<void>,
  openProjectFile: () =>
    ipcRenderer.invoke(CHANNELS.PROJECT_OPEN_DIALOG) as Promise<{
      fileName: string;
      content: string;
    } | null>,
  saveProjectFile: (suggestedName: string, content: string) =>
    ipcRenderer.invoke(CHANNELS.PROJECT_SAVE_DIALOG, suggestedName, content) as Promise<{
      filePath: string;
    } | null>,
  saveSvgFile: (suggestedName: string, svgContent: string) =>
    ipcRenderer.invoke(CHANNELS.EXPORT_SVG_DIALOG, suggestedName, svgContent) as Promise<{
      filePath: string;
    } | null>,
  importImageFile: () =>
    ipcRenderer.invoke(CHANNELS.IMPORT_IMAGE_DIALOG) as Promise<{
      fileName: string;
      dataUrl: string;
    } | null>,
  discoverDesktopPlugins: () =>
    ipcRenderer.invoke(CHANNELS.PLUGINS_DISCOVER) as Promise<Array<Record<string, unknown>>>,
  runPythonPlugin: (req: PythonPluginRunRequest) =>
    ipcRenderer.invoke(CHANNELS.PLUGINS_RUN_PYTHON, req) as Promise<Record<string, unknown>>,
  aiDetectRegions: (req: DetectRegionsRequest) =>
    ipcRenderer.invoke(CHANNELS.AI_DETECT_REGIONS, req),
  aiPromptWorkflow: (req: PromptWorkflowRequest) =>
    ipcRenderer.invoke(CHANNELS.AI_PROMPT_WORKFLOW, req),
  aiOptimizeSvg: (req: OptimizeSvgRequest) =>
    ipcRenderer.invoke(CHANNELS.AI_OPTIMIZE_SVG, req),
};

contextBridge.exposeInMainWorld("vectorforge", desktopApi);
