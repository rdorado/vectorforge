"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
// Keep channel literals self-contained in the sandboxed CommonJS preload bundle
// while enforcing exact parity with IPC_CHANNELS at compile time.
const CHANNELS = {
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
const desktopApi = {
    isElectron: true,
    getAppInfo: () => electron_1.ipcRenderer.invoke(CHANNELS.APP_GET_INFO),
    closeWindow: () => electron_1.ipcRenderer.invoke(CHANNELS.APP_CLOSE_WINDOW),
    openProjectFile: () => electron_1.ipcRenderer.invoke(CHANNELS.PROJECT_OPEN_DIALOG),
    saveProjectFile: (suggestedName, content) => electron_1.ipcRenderer.invoke(CHANNELS.PROJECT_SAVE_DIALOG, suggestedName, content),
    saveSvgFile: (suggestedName, svgContent) => electron_1.ipcRenderer.invoke(CHANNELS.EXPORT_SVG_DIALOG, suggestedName, svgContent),
    importImageFile: () => electron_1.ipcRenderer.invoke(CHANNELS.IMPORT_IMAGE_DIALOG),
    discoverDesktopPlugins: () => electron_1.ipcRenderer.invoke(CHANNELS.PLUGINS_DISCOVER),
    runPythonPlugin: (req) => electron_1.ipcRenderer.invoke(CHANNELS.PLUGINS_RUN_PYTHON, req),
    aiDetectRegions: (req) => electron_1.ipcRenderer.invoke(CHANNELS.AI_DETECT_REGIONS, req),
    aiPromptWorkflow: (req) => electron_1.ipcRenderer.invoke(CHANNELS.AI_PROMPT_WORKFLOW, req),
    aiOptimizeSvg: (req) => electron_1.ipcRenderer.invoke(CHANNELS.AI_OPTIMIZE_SVG, req),
};
electron_1.contextBridge.exposeInMainWorld("vectorforge", desktopApi);
