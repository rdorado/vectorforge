import { contextBridge, ipcRenderer } from "electron";
import {
  IPC_CHANNELS,
  type DetectRegionsRequest,
  type OptimizeSvgRequest,
  type PromptWorkflowRequest,
  type PythonPluginRunRequest,
  type VectorForgeDesktopAPI,
} from "../shared/ipcChannels.js";

const desktopApi: VectorForgeDesktopAPI = {
  isElectron: true,
  getAppInfo: () =>
    ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO) as Promise<{
      version: string;
      platform: string;
      pluginsDir: string;
    }>,
  openProjectFile: () =>
    ipcRenderer.invoke(IPC_CHANNELS.PROJECT_OPEN_DIALOG) as Promise<{
      fileName: string;
      content: string;
    } | null>,
  saveProjectFile: (suggestedName: string, content: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROJECT_SAVE_DIALOG, suggestedName, content) as Promise<{
      filePath: string;
    } | null>,
  saveSvgFile: (suggestedName: string, svgContent: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.EXPORT_SVG_DIALOG, suggestedName, svgContent) as Promise<{
      filePath: string;
    } | null>,
  importImageFile: () =>
    ipcRenderer.invoke(IPC_CHANNELS.IMPORT_IMAGE_DIALOG) as Promise<{
      fileName: string;
      dataUrl: string;
    } | null>,
  discoverDesktopPlugins: () =>
    ipcRenderer.invoke(IPC_CHANNELS.PLUGINS_DISCOVER) as Promise<
      Array<Record<string, unknown>>
    >,
  runPythonPlugin: (req: PythonPluginRunRequest) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLUGINS_RUN_PYTHON, req) as Promise<
      Record<string, unknown>
    >,
  aiDetectRegions: (req: DetectRegionsRequest) =>
    ipcRenderer.invoke(IPC_CHANNELS.AI_DETECT_REGIONS, req),
  aiPromptWorkflow: (req: PromptWorkflowRequest) =>
    ipcRenderer.invoke(IPC_CHANNELS.AI_PROMPT_WORKFLOW, req),
  aiOptimizeSvg: (req: OptimizeSvgRequest) =>
    ipcRenderer.invoke(IPC_CHANNELS.AI_OPTIMIZE_SVG, req),
};

contextBridge.exposeInMainWorld("vectorforge", desktopApi);
