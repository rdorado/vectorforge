import type {
  GraphExecutionSnapshot,
  GraphNode,
  ImageNode,
  NodeExecutionResult,
  PluginManifest,
  RasterPayload,
  SelectionMaskPayload,
  VectorDocumentData,
  VectorisationMethod,
} from "@shared/types/vectorforge";
import { platformBridge } from "@shared/lib/platformBridge";
import {
  applyBackgroundRemoval,
  applyBoxBlur,
  applyColorQuantization,
  applyContrastBrightness,
  applyDenoise,
  applyLevelsGamma,
  applySharpen,
  applySobelEdgeDetect,
  applyThreshold,
  computeHistogram,
  createSelectionMaskFromMagicWand,
  dataUrlToImageData,
  imageDataToDataUrl,
} from "@features/raster/engine/rasterFilters";
import {
  cleanupVectorDocument,
  offsetVectorDocument,
  simplifyVectorDocument,
  smoothVectorDocument,
  traceVectorDocument,
} from "@features/vector/engine/vectorisation";
import { serializeVectorDocumentToSvg } from "@features/vector/engine/svgSerializer";
import { executeCustomJsPlugin } from "@features/plugins/services/pluginRegistry";

function topologicalSort(nodes: GraphNode[], edges: ImageNode["graph"]["edges"]): GraphNode[] {
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  const nodeMap = new Map<string, GraphNode>();

  for (const n of nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
    nodeMap.set(n.id, n);
  }
  for (const e of edges) {
    if (nodeMap.has(e.sourceNodeId) && nodeMap.has(e.targetNodeId)) {
      adj.get(e.sourceNodeId)!.push(e.targetNodeId);
      inDegree.set(e.targetNodeId, (inDegree.get(e.targetNodeId) || 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const ordered: GraphNode[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const node = nodeMap.get(id);
    if (node) ordered.push(node);
    for (const nxt of adj.get(id) || []) {
      const nextDeg = (inDegree.get(nxt) || 0) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }

  for (const n of nodes) {
    if (!ordered.some((o) => o.id === n.id)) ordered.push(n);
  }
  return ordered;
}

export async function executeImageNodeGraph(
  imageNode: ImageNode,
  plugins: Record<string, PluginManifest>
): Promise<GraphExecutionSnapshot> {
  const startedAt = performance.now();
  const baseImgData = await dataUrlToImageData(imageNode.sourceImageUrl, 360);
  const baseW = baseImgData.width;
  const baseH = baseImgData.height;

  const orderedNodes = topologicalSort(imageNode.graph.nodes, imageNode.graph.edges);
  const nodeResults: Record<string, NodeExecutionResult> = {};
  const portOutputs = new Map<string, Record<string, unknown>>();

  let lastRaster: ImageData = baseImgData;
  let lastVector: VectorDocumentData | undefined;
  let lastMask: SelectionMaskPayload | undefined;

  for (const gNode of orderedNodes) {
    const t0 = performance.now();
    const incomingEdges = imageNode.graph.edges.filter((e) => e.targetNodeId === gNode.id);
    const inputs: Record<string, unknown> = {};
    for (const edge of incomingEdges) {
      const srcOut = portOutputs.get(edge.sourceNodeId);
      if (srcOut && edge.sourcePortId in srcOut) {
        inputs[edge.targetPortId] = srcOut[edge.sourcePortId];
      }
    }

    const plugin = plugins[gNode.pluginId];

    if (gNode.disabled || (plugin && !plugin.enabled)) {
      const passthrough: Record<string, unknown> = {};
      if (inputs.image) passthrough.image = inputs.image;
      if (inputs.vector) passthrough.vector = inputs.vector;
      portOutputs.set(gNode.id, passthrough);
      nodeResults[gNode.id] = { nodeId: gNode.id, durationMs: 0, outputs: passthrough };
      continue;
    }

    try {
      let outputs: Record<string, unknown> = {};
      const inImg = (inputs.image as ImageData | undefined) || lastRaster;
      const inVec = (inputs.vector as VectorDocumentData | undefined) || lastVector;
      const p = gNode.params;

      if (plugin?.runtime === "javascript" && plugin.customCode) {
        outputs = executeCustomJsPlugin(plugin, { image: inImg, vector: inVec }, p);
        if (outputs.image instanceof ImageData) lastRaster = outputs.image;
      } else if (plugin?.runtime === "python-spec" && plugin.entrypoint) {
        const pyRes = await platformBridge.runPythonPlugin({
          pluginId: plugin.id,
          entrypoint: plugin.entrypoint,
          inputs: { vector: inVec },
          params: p,
        });
        outputs = pyRes ?? (inVec ? { vector: inVec } : { image: inImg });
      } else {
        switch (gNode.pluginId) {
          case "raster.input":
            outputs = { image: baseImgData };
            lastRaster = baseImgData;
            break;
          case "raster.contrast": {
            const outImg = applyContrastBrightness(inImg, Number(p.contrast ?? 0), Number(p.brightness ?? 0));
            lastRaster = outImg;
            outputs = { image: outImg };
            break;
          }
          case "raster.levels": {
            const outImg = applyLevelsGamma(
              inImg,
              Number(p.blackPoint ?? 0),
              Number(p.whitePoint ?? 255),
              Number(p.gamma ?? 1)
            );
            lastRaster = outImg;
            outputs = { image: outImg };
            break;
          }
          case "raster.sharpen": {
            const outImg = applySharpen(inImg, Number(p.amount ?? 0.5));
            lastRaster = outImg;
            outputs = { image: outImg };
            break;
          }
          case "raster.blur": {
            const outImg = applyBoxBlur(inImg, Number(p.radius ?? 1));
            lastRaster = outImg;
            outputs = { image: outImg };
            break;
          }
          case "raster.denoise": {
            const outImg = applyDenoise(inImg, Number(p.strength ?? 1));
            lastRaster = outImg;
            outputs = { image: outImg };
            break;
          }
          case "raster.quantize": {
            const outImg = applyColorQuantization(inImg, Number(p.colors ?? 6));
            lastRaster = outImg;
            outputs = { image: outImg };
            break;
          }
          case "raster.threshold": {
            const outImg = applyThreshold(inImg, Number(p.threshold ?? 128), Boolean(p.invert ?? false));
            lastRaster = outImg;
            outputs = { image: outImg };
            break;
          }
          case "raster.edge_detect": {
            const outImg = applySobelEdgeDetect(inImg, Number(p.sensitivity ?? 1.2));
            lastRaster = outImg;
            outputs = { image: outImg };
            break;
          }
          case "raster.bg_remove": {
            const outImg = applyBackgroundRemoval(inImg, Number(p.tolerance ?? 30));
            lastRaster = outImg;
            outputs = { image: outImg };
            break;
          }
          case "selection.magic_wand": {
            const mask = createSelectionMaskFromMagicWand(
              inImg,
              Number(p.seedX ?? 0.5),
              Number(p.seedY ?? 0.5),
              Number(p.tolerance ?? 28)
            );
            lastMask = mask;
            outputs = { mask };
            break;
          }
          case "vector.trace_svg": {
            const method = (p.method as VectorisationMethod) || "outline";
            const doc = traceVectorDocument(inImg, method, Number(p.detail ?? 6), baseW, baseH);
            lastVector = doc;
            outputs = { vector: doc };
            break;
          }
          case "vector.simplify":
            if (inVec) {
              const doc = simplifyVectorDocument(inVec, Number(p.tolerance ?? 2));
              lastVector = doc;
              outputs = { vector: doc };
            }
            break;
          case "vector.smooth":
            if (inVec) {
              const doc = smoothVectorDocument(inVec, Number(p.iterations ?? 1), Number(p.tension ?? 0.5));
              lastVector = doc;
              outputs = { vector: doc };
            }
            break;
          case "vector.cleanup":
            if (inVec) {
              const doc = cleanupVectorDocument(inVec, Number(p.minArea ?? 45));
              lastVector = doc;
              outputs = { vector: doc };
            }
            break;
          case "vector.offset":
            if (inVec) {
              const doc = offsetVectorDocument(inVec, Number(p.offsetPx ?? 0));
              lastVector = doc;
              outputs = { vector: doc };
            }
            break;
          case "utility.export":
            if (inVec) {
              const strokeOnly = p.target === "Laser Cutting" || p.target === "CNC";
              outputs = { file: serializeVectorDocumentToSvg(inVec, strokeOnly, imageNode.name) };
            }
            break;
          default:
            if (inputs.vector) outputs = { vector: inputs.vector };
            else if (inputs.image) outputs = { image: inputs.image };
            break;
        }
      }

      const previewOutputs: Record<string, unknown> = { ...outputs };
      if (outputs.image instanceof ImageData) {
        previewOutputs.imagePreviewUrl = imageDataToDataUrl(outputs.image);
      }

      portOutputs.set(gNode.id, outputs);
      nodeResults[gNode.id] = {
        nodeId: gNode.id,
        durationMs: Math.round((performance.now() - t0) * 10) / 10,
        outputs: previewOutputs,
      };
    } catch (err) {
      nodeResults[gNode.id] = {
        nodeId: gNode.id,
        durationMs: Math.round((performance.now() - t0) * 10) / 10,
        outputs: {},
        error: err instanceof Error ? err.message : "Node execution failed",
      };
    }
  }

  const finalRaster: RasterPayload = {
    width: lastRaster.width,
    height: lastRaster.height,
    dataUrl: imageDataToDataUrl(lastRaster),
    histogram: computeHistogram(lastRaster),
  };

  return {
    imageNodeId: imageNode.id,
    executedAt: Date.now(),
    totalDurationMs: Math.round((performance.now() - startedAt) * 10) / 10,
    nodeResults,
    finalRaster,
    finalVector: lastVector,
    finalMask: lastMask,
  };
}
