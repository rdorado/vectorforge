export const IPC_CHANNELS = {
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
} as const;

export interface DetectRegionsRequest {
  imageDataUrl: string;
  parentName?: string;
  existingChildren?: string[];
}

export interface PromptWorkflowRequest {
  prompt: string;
  imageDataUrl?: string;
  activeNodeName?: string;
  treeSummary?: string;
  currentGraphNodes?: Array<{ id: string; pluginId: string; label: string }>;
}

export interface OptimizeSvgRequest {
  regionName?: string;
  pathCount?: number;
  totalAnchors?: number;
  targetProfile?: string;
  sampleColors?: string[];
}

export interface PythonPluginRunRequest {
  pluginId: string;
  entrypoint: string;
  inputs: Record<string, unknown>;
  params: Record<string, number | string | boolean>;
}

export interface VectorForgeDesktopAPI {
  isElectron: true;
  getAppInfo: () => Promise<{ version: string; platform: string; pluginsDir: string }>;
  closeWindow: () => Promise<void>;
  openProjectFile: () => Promise<{ fileName: string; content: string } | null>;
  saveProjectFile: (suggestedName: string, content: string) => Promise<{ filePath: string } | null>;
  saveSvgFile: (suggestedName: string, svgContent: string) => Promise<{ filePath: string } | null>;
  importImageFile: () => Promise<{ fileName: string; dataUrl: string } | null>;
  discoverDesktopPlugins: () => Promise<Array<Record<string, unknown>>>;
  runPythonPlugin: (req: PythonPluginRunRequest) => Promise<Record<string, unknown>>;
  aiDetectRegions: (req: DetectRegionsRequest) => Promise<unknown>;
  aiPromptWorkflow: (req: PromptWorkflowRequest) => Promise<unknown>;
  aiOptimizeSvg: (req: OptimizeSvgRequest) => Promise<unknown>;
}
