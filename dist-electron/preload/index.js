import { contextBridge, ipcRenderer } from "electron";
import { IPC_CHANNELS, } from "../shared/ipcChannels.js";
const desktopApi = {
    isElectron: true,
    getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO),
    openProjectFile: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_OPEN_DIALOG),
    saveProjectFile: (suggestedName, content) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_SAVE_DIALOG, suggestedName, content),
    saveSvgFile: (suggestedName, svgContent) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_SVG_DIALOG, suggestedName, svgContent),
    importImageFile: () => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_IMAGE_DIALOG),
    discoverDesktopPlugins: () => ipcRenderer.invoke(IPC_CHANNELS.PLUGINS_DISCOVER),
    runPythonPlugin: (req) => ipcRenderer.invoke(IPC_CHANNELS.PLUGINS_RUN_PYTHON, req),
    aiDetectRegions: (req) => ipcRenderer.invoke(IPC_CHANNELS.AI_DETECT_REGIONS, req),
    aiPromptWorkflow: (req) => ipcRenderer.invoke(IPC_CHANNELS.AI_PROMPT_WORKFLOW, req),
    aiOptimizeSvg: (req) => ipcRenderer.invoke(IPC_CHANNELS.AI_OPTIMIZE_SVG, req),
};
contextBridge.exposeInMainWorld("vectorforge", desktopApi);
