import { platformBridge } from "@shared/lib/platformBridge";
import type { ExportTargetProfile, VectorisationMethod } from "@shared/types/vectorforge";

export interface AIDetectedRegion {
  name: string;
  category: string;
  x: number;
  y: number;
  width: number;
  height: number;
  suggestedVectorMethod: VectorisationMethod;
  rationale: string;
}

export interface DetectRegionsResponse {
  strategySummary?: string;
  regions: AIDetectedRegion[];
}

export interface AIWorkflowPlan {
  explanation: string;
  targetProfile: ExportTargetProfile;
  vectorMethod: VectorisationMethod;
  graphAdjustments: Array<{
    pluginId: string;
    action: "configure" | "add" | "disable";
    paramsJson: string;
    reason: string;
  }>;
  suggestedRegions: Array<{
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
  exportGuidelines: string[];
}

export interface OptimizeSvgResponse {
  summary: string;
  simplifyTolerance: number;
  minPathArea: number;
  smoothIterations: number;
  strokeOnly: boolean;
  recommendedColors: number;
  checklist: string[];
}

export const aiClient = {
  detectRegions(payload: {
    imageDataUrl: string;
    parentName?: string;
    existingChildren?: string[];
  }): Promise<DetectRegionsResponse> {
    return platformBridge.detectRegions(payload) as Promise<DetectRegionsResponse>;
  },

  promptWorkflow(payload: {
    prompt: string;
    imageDataUrl?: string;
    activeNodeName?: string;
    treeSummary?: string;
    currentGraphNodes?: Array<{ id: string; pluginId: string; label: string }>;
  }): Promise<AIWorkflowPlan> {
    return platformBridge.promptWorkflow(payload) as Promise<AIWorkflowPlan>;
  },

  optimizeSvg(payload: {
    regionName?: string;
    pathCount?: number;
    totalAnchors?: number;
    targetProfile?: string;
    sampleColors?: string[];
  }): Promise<OptimizeSvgResponse> {
    return platformBridge.optimizeSvg(payload) as Promise<OptimizeSvgResponse>;
  },
};
