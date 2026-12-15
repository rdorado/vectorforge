export type DataType =
  | "RasterImage"
  | "VectorDocument"
  | "VectorPath"
  | "SelectionMask"
  | "ProjectNode"
  | "Metadata"
  | "Text"
  | "Prompt"
  | "AIResult"
  | "File";

export type PluginCategory = "Raster" | "Vector" | "Selection" | "AI" | "Utility";

export type VectorisationMethod =
  | "outline"
  | "centreline"
  | "polygon"
  | "blueprint"
  | "map"
  | "ai-assisted";

export type CanvasViewMode = "raster" | "vector" | "overlay" | "composite";

export type ActiveCanvasTool = "select" | "crop-region" | "bezier-edit" | "magic-wand";

export type ExportTargetProfile =
  | "Web"
  | "CNC"
  | "Laser Cutting"
  | "Embroidery"
  | "Game Assets"
  | "General";

export interface NormalizedRect {
  x: number; // 0..1 relative to root artwork
  y: number; // 0..1 relative to root artwork
  width: number; // 0..1
  height: number; // 0..1
}

export interface Point2D {
  x: number;
  y: number;
}

export interface BezierPoint {
  id: string;
  x: number;
  y: number;
  inHandle: Point2D | null; // relative offset from (x, y)
  outHandle: Point2D | null; // relative offset from (x, y)
  isCorner: boolean;
}

export interface VectorPathEntity {
  id: string;
  name: string;
  points: BezierPoint[];
  closed: boolean;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  area: number;
  visible: boolean;
}

export interface VectorDocumentData {
  width: number;
  height: number;
  paths: VectorPathEntity[];
  method: VectorisationMethod;
  totalAnchors: number;
  complexityScore: number;
}

export interface RasterPayload {
  width: number;
  height: number;
  dataUrl: string;
  histogram?: {
    r: number[];
    g: number[];
    b: number[];
    luma: number[];
  };
}

export interface SelectionMaskPayload {
  width: number;
  height: number;
  coveragePercent: number;
  previewDataUrl: string;
  bounds: NormalizedRect;
}

export interface PortDefinition {
  id: string;
  name: string;
  dataType: DataType;
}

export type ParameterControlType = "slider" | "number" | "select" | "boolean" | "color" | "text";

export interface PluginParameterSchema {
  key: string;
  label: string;
  type: ParameterControlType;
  defaultValue: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: Array<{ label: string; value: string }>;
  description?: string;
}

export interface PluginManifest {
  id: string;
  name: string;
  description: string;
  author: string;
  category: PluginCategory;
  version: string;
  sdkVersion: string;
  runtime: "builtin" | "javascript" | "python-spec" | "wasm-spec";
  inputs: PortDefinition[];
  outputs: PortDefinition[];
  parameters: PluginParameterSchema[];
  enabled: boolean;
  compatible: boolean;
  compatibilityNote?: string;
  customCode?: string;
}

export interface GraphNode {
  id: string;
  pluginId: string;
  label: string;
  position: Point2D;
  disabled: boolean;
  params: Record<string, number | string | boolean>;
}

export interface GraphEdge {
  id: string;
  sourceNodeId: string;
  sourcePortId: string;
  targetNodeId: string;
  targetPortId: string;
  dataType: DataType;
}

export interface ProcessingGraph {
  id: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface OperationHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
}

export interface ImageNode {
  id: string;
  name: string;
  parentId: string | null;
  childrenIds: string[];
  bounds: NormalizedRect;
  sourceImageUrl: string; // root source or cropped region dataUrl
  vectorNodeId: string;
  graph: ProcessingGraph;
  metadata: {
    tags: string[];
    notes: string;
    detectedCategory?: string;
    lastProcessedMs?: number;
  };
  history: OperationHistoryEntry[];
  visible: boolean;
  locked: boolean;
  opacity: number;
  expanded: boolean;
}

export interface VectorNode {
  id: string;
  name: string;
  imageNodeId: string;
  parentId: string | null;
  childrenIds: string[];
  linkedToRaster: boolean;
  visible: boolean;
  document: VectorDocumentData;
}

export interface ExportSettings {
  profile: ExportTargetProfile;
  precision: number;
  preserveLayers: boolean;
  embedMetadata: boolean;
  scale: number;
  strokeOnly: boolean;
}

export interface NodeExecutionResult {
  nodeId: string;
  durationMs: number;
  outputs: Record<string, unknown>;
  error?: string;
}

export interface GraphExecutionSnapshot {
  imageNodeId: string;
  executedAt: number;
  totalDurationMs: number;
  nodeResults: Record<string, NodeExecutionResult>;
  finalRaster?: RasterPayload;
  finalVector?: VectorDocumentData;
  finalMask?: SelectionMaskPayload;
}

export interface VForgeProject {
  formatVersion: "1.0.0";
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  rootWidth: number;
  rootHeight: number;
  rootImageNodeId: string;
  rootVectorNodeId: string;
  imageNodes: Record<string, ImageNode>;
  vectorNodes: Record<string, VectorNode>;
  pluginRefs: Array<{ id: string; version: string; enabled: boolean }>;
  exportSettings: ExportSettings;
}

export const DATA_TYPE_COLORS: Record<DataType, string> = {
  RasterImage: "#3B82F6",
  VectorDocument: "#10B981",
  VectorPath: "#34D399",
  SelectionMask: "#F59E0B",
  ProjectNode: "#8B5CF6",
  Metadata: "#94A3B8",
  Text: "#38BDF8",
  Prompt: "#EC4899",
  AIResult: "#A855F7",
  File: "#64748B",
};
