import type {
  GraphEdge,
  GraphNode,
  ImageNode,
  NormalizedRect,
  ProcessingGraph,
  VForgeProject,
  VectorNode,
  VectorisationMethod,
} from "@shared/types/vectorforge";
import { BUILTIN_PLUGINS } from "@features/plugins/services/pluginRegistry";
import { extractRegionDataUrl } from "@features/raster/engine/rasterFilters";

import knightCastleUrl from "../../assets/images/knight_castle_illustration_1797351108212.jpg";
import mechanicalEmblemUrl from "../../assets/images/mechanical_emblem_badge_1797351109516.jpg";

export const SAMPLE_ARTWORKS = [
  {
    id: "knight-castle",
    label: "Knight & Castle Scene",
    url: knightCastleUrl,
    description: "Hierarchical illustration decomposition (Character, Sword, Castle, Trees)",
  },
  {
    id: "summit-emblem",
    label: "Summit Dynamics Emblem",
    url: mechanicalEmblemUrl,
    description: "Clean geometric badge logo ideal for Outline & Laser Cutting vectorisation",
  },
];

export function createStandardProcessingGraph(
  prefix: string,
  method: VectorisationMethod = "outline",
  colors = 6
): ProcessingGraph {
  const nodes: GraphNode[] = [
    { id: `${prefix}-n1`, pluginId: "raster.input", label: "Region Image", position: { x: 24, y: 74 }, disabled: false, params: {} },
    { id: `${prefix}-n2`, pluginId: "raster.contrast", label: "Contrast", position: { x: 230, y: 40 }, disabled: false, params: { contrast: 14, brightness: 2 } },
    { id: `${prefix}-n3`, pluginId: "raster.denoise", label: "Denoise", position: { x: 440, y: 40 }, disabled: false, params: { strength: 1.25 } },
    { id: `${prefix}-n4`, pluginId: "raster.quantize", label: "Color Reduction", position: { x: 650, y: 40 }, disabled: false, params: { colors } },
    { id: `${prefix}-n5`, pluginId: "vector.trace_svg", label: "Trace SVG", position: { x: 860, y: 40 }, disabled: false, params: { method, detail: 6 } },
    { id: `${prefix}-n6`, pluginId: "vector.simplify", label: "Bezier Simplify", position: { x: 1070, y: 40 }, disabled: false, params: { tolerance: 1.8 } },
    { id: `${prefix}-n7`, pluginId: "utility.export", label: "Export", position: { x: 1280, y: 74 }, disabled: false, params: { target: "Web" } },
  ];

  const edges: GraphEdge[] = [
    { id: `${prefix}-e1`, sourceNodeId: `${prefix}-n1`, sourcePortId: "image", targetNodeId: `${prefix}-n2`, targetPortId: "image", dataType: "RasterImage" },
    { id: `${prefix}-e2`, sourceNodeId: `${prefix}-n2`, sourcePortId: "image", targetNodeId: `${prefix}-n3`, targetPortId: "image", dataType: "RasterImage" },
    { id: `${prefix}-e3`, sourceNodeId: `${prefix}-n3`, sourcePortId: "image", targetNodeId: `${prefix}-n4`, targetPortId: "image", dataType: "RasterImage" },
    { id: `${prefix}-e4`, sourceNodeId: `${prefix}-n4`, sourcePortId: "image", targetNodeId: `${prefix}-n5`, targetPortId: "image", dataType: "RasterImage" },
    { id: `${prefix}-e5`, sourceNodeId: `${prefix}-n5`, sourcePortId: "vector", targetNodeId: `${prefix}-n6`, targetPortId: "vector", dataType: "VectorDocument" },
    { id: `${prefix}-e6`, sourceNodeId: `${prefix}-n6`, sourcePortId: "vector", targetNodeId: `${prefix}-n7`, targetPortId: "vector", dataType: "VectorDocument" },
  ];

  return { id: `graph-${prefix}`, nodes, edges };
}

function makeEmptyVectorNode(
  id: string,
  name: string,
  imageNodeId: string,
  parentId: string | null,
  childrenIds: string[],
  method: VectorisationMethod = "outline"
): VectorNode {
  return {
    id,
    name: `${name} Paths`,
    imageNodeId,
    parentId,
    childrenIds,
    linkedToRaster: true,
    visible: true,
    document: { width: 320, height: 240, paths: [], method, totalAnchors: 0, complexityScore: 0 },
  };
}

export async function createDefaultKnightProject(): Promise<VForgeProject> {
  const rootUrl = SAMPLE_ARTWORKS[0].url;
  const specs: Array<{
    id: string;
    vecId: string;
    name: string;
    parentId: string | null;
    childrenIds: string[];
    bounds: NormalizedRect;
    method: VectorisationMethod;
    colors: number;
    tags: string[];
  }> = [
    { id: "img-root", vecId: "vec-root", name: "Original Image", parentId: null, childrenIds: ["img-char", "img-bg"], bounds: { x: 0, y: 0, width: 1, height: 1 }, method: "outline", colors: 6, tags: ["master", "composite"] },
    { id: "img-char", vecId: "vec-char", name: "Character", parentId: "img-root", childrenIds: ["img-head", "img-sword", "img-body"], bounds: { x: 0.06, y: 0.05, width: 0.48, height: 0.88 }, method: "outline", colors: 5, tags: ["foreground", "hero"] },
    { id: "img-head", vecId: "vec-head", name: "Helmet & Plume", parentId: "img-char", childrenIds: [], bounds: { x: 0.17, y: 0.11, width: 0.17, height: 0.21 }, method: "outline", colors: 4, tags: ["head", "detail"] },
    { id: "img-sword", vecId: "vec-sword", name: "Sword", parentId: "img-char", childrenIds: [], bounds: { x: 0.26, y: 0.05, width: 0.17, height: 0.86 }, method: "polygon", colors: 4, tags: ["weapon", "hard-edge"] },
    { id: "img-body", vecId: "vec-body", name: "Armor & Cloak", parentId: "img-char", childrenIds: [], bounds: { x: 0.07, y: 0.28, width: 0.45, height: 0.62 }, method: "outline", colors: 5, tags: ["armor", "cape"] },
    { id: "img-bg", vecId: "vec-bg", name: "Background", parentId: "img-root", childrenIds: ["img-castle", "img-trees"], bounds: { x: 0.52, y: 0.04, width: 0.47, height: 0.94 }, method: "map", colors: 6, tags: ["environment"] },
    { id: "img-castle", vecId: "vec-castle", name: "Castle", parentId: "img-bg", childrenIds: [], bounds: { x: 0.61, y: 0.05, width: 0.34, height: 0.66 }, method: "blueprint", colors: 5, tags: ["architecture"] },
    { id: "img-trees", vecId: "vec-trees", name: "Trees", parentId: "img-bg", childrenIds: [], bounds: { x: 0.53, y: 0.46, width: 0.46, height: 0.52 }, method: "outline", colors: 4, tags: ["foliage"] },
  ];

  const imageNodes: Record<string, ImageNode> = {};
  const vectorNodes: Record<string, VectorNode> = {};

  const extracted = await Promise.all(
    specs.map(async (s) => {
      const res = await extractRegionDataUrl(rootUrl, s.bounds, s.id === "img-root" ? 720 : 480);
      return { spec: s, res };
    })
  );

  for (const { spec, res } of extracted) {
    const parentVecId = spec.parentId ? specs.find((x) => x.id === spec.parentId)?.vecId ?? null : null;
    const childVecIds = spec.childrenIds
      .map((cid) => specs.find((x) => x.id === cid)?.vecId)
      .filter((v): v is string => Boolean(v));

    imageNodes[spec.id] = {
      id: spec.id,
      name: spec.name,
      parentId: spec.parentId,
      childrenIds: spec.childrenIds,
      bounds: spec.bounds,
      sourceImageUrl: res.dataUrl,
      vectorNodeId: spec.vecId,
      graph: createStandardProcessingGraph(spec.id, spec.method, spec.colors),
      metadata: {
        tags: spec.tags,
        notes: `${spec.name} region (${res.width}×${res.height}px)`,
        detectedCategory: spec.tags[0],
      },
      history: [
        {
          id: `hist-${spec.id}-init`,
          timestamp: new Date().toISOString(),
          action: "Region Initialized",
          detail: `Created non-destructive bounds (${Math.round(spec.bounds.width * 100)}% × ${Math.round(spec.bounds.height * 100)}%)`,
        },
      ],
      visible: true,
      locked: false,
      opacity: 1,
      expanded: true,
    };

    vectorNodes[spec.vecId] = makeEmptyVectorNode(spec.vecId, spec.name, spec.id, parentVecId, childVecIds, spec.method);
  }

  return {
    formatVersion: "1.0.0",
    id: "proj-knight-castle",
    name: "Knight & Castle Composition",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    rootWidth: extracted[0].res.width,
    rootHeight: extracted[0].res.height,
    rootImageNodeId: "img-root",
    rootVectorNodeId: "vec-root",
    imageNodes,
    vectorNodes,
    pluginRefs: BUILTIN_PLUGINS.map((p) => ({ id: p.id, version: p.version, enabled: p.enabled })),
    exportSettings: { profile: "Web", precision: 2, preserveLayers: true, embedMetadata: true, scale: 1, strokeOnly: false },
  };
}

export async function createSingleImageProject(
  title: string,
  sourceUrl: string,
  method: VectorisationMethod = "outline"
): Promise<VForgeProject> {
  const rootRes = await extractRegionDataUrl(sourceUrl, { x: 0, y: 0, width: 1, height: 1 }, 720);
  const rootId = "img-root";
  const vecId = "vec-root";

  return {
    formatVersion: "1.0.0",
    id: `proj-${Date.now()}`,
    name: title,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    rootWidth: rootRes.width,
    rootHeight: rootRes.height,
    rootImageNodeId: rootId,
    rootVectorNodeId: vecId,
    imageNodes: {
      [rootId]: {
        id: rootId,
        name: "Original Image",
        parentId: null,
        childrenIds: [],
        bounds: { x: 0, y: 0, width: 1, height: 1 },
        sourceImageUrl: rootRes.dataUrl,
        vectorNodeId: vecId,
        graph: createStandardProcessingGraph(rootId, method, 5),
        metadata: { tags: ["root", "imported"], notes: `Imported raster (${rootRes.width}×${rootRes.height}px)` },
        history: [{ id: `hist-${Date.now()}`, timestamp: new Date().toISOString(), action: "Imported Raster", detail: `Loaded ${title} (${rootRes.width}×${rootRes.height}px)` }],
        visible: true,
        locked: false,
        opacity: 1,
        expanded: true,
      },
    },
    vectorNodes: {
      [vecId]: makeEmptyVectorNode(vecId, "Original Image", rootId, null, [], method),
    },
    pluginRefs: BUILTIN_PLUGINS.map((p) => ({ id: p.id, version: p.version, enabled: p.enabled })),
    exportSettings: { profile: "Web", precision: 2, preserveLayers: true, embedMetadata: true, scale: 1, strokeOnly: false },
  };
}

export function createBlankProject(title = "Untitled Artwork", width = 720, height = 480): VForgeProject {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, width - 48, height - 48);
  }
  const blankDataUrl = canvas.toDataURL("image/png");
  const rootId = "img-root";
  const vecId = "vec-root";

  return {
    formatVersion: "1.0.0",
    id: `proj-new-${Date.now()}`,
    name: title,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    rootWidth: width,
    rootHeight: height,
    rootImageNodeId: rootId,
    rootVectorNodeId: vecId,
    imageNodes: {
      [rootId]: {
        id: rootId,
        name: "Blank Canvas",
        parentId: null,
        childrenIds: [],
        bounds: { x: 0, y: 0, width: 1, height: 1 },
        sourceImageUrl: blankDataUrl,
        vectorNodeId: vecId,
        graph: createStandardProcessingGraph(rootId, "outline", 4),
        metadata: { tags: ["blank", "new"], notes: `Blank studio canvas (${width}×${height}px)` },
        history: [
          {
            id: `hist-${Date.now()}`,
            timestamp: new Date().toISOString(),
            action: "New Project Created",
            detail: `Initialized blank ${width}×${height}px workspace`,
          },
        ],
        visible: true,
        locked: false,
        opacity: 1,
        expanded: true,
      },
    },
    vectorNodes: {
      [vecId]: makeEmptyVectorNode(vecId, "Blank Canvas", rootId, null, [], "outline"),
    },
    pluginRefs: BUILTIN_PLUGINS.map((p) => ({ id: p.id, version: p.version, enabled: p.enabled })),
    exportSettings: { profile: "Web", precision: 2, preserveLayers: true, embedMetadata: true, scale: 1, strokeOnly: false },
  };
}

