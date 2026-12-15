import { create } from "zustand";
import type {
  ExportSettings,
  GraphEdge,
  GraphExecutionSnapshot,
  GraphNode,
  ImageNode,
  NormalizedRect,
  VForgeProject,
  VectorDocumentData,
  VectorNode,
  VectorisationMethod,
} from "@shared/types/vectorforge";
import {
  SAMPLE_ARTWORKS,
  createBlankProject,
  createDefaultKnightProject,
  createSingleImageProject,
  createStandardProcessingGraph,
} from "@renderer/data/defaultProject";
import { executeImageNodeGraph } from "@features/graph/engine/graphExecutor";
import { extractRegionDataUrl } from "@features/raster/engine/rasterFilters";
import { projectPersistence } from "@features/project/services/projectPersistence";
import { platformBridge } from "@shared/lib/platformBridge";
import { usePluginStore } from "./usePluginStore";
import { useWorkspaceStore } from "./useWorkspaceStore";
import type { AIWorkflowPlan } from "@features/ai/services/aiClient";

interface ProjectStoreState {
  project: VForgeProject | null;
  snapshots: Record<string, GraphExecutionSnapshot>;

  bootProject: () => Promise<void>;
  createNewProject: () => Promise<void>;
  closeActiveProject: () => Promise<void>;
  selectSample: (sampleId: string) => Promise<void>;
  importImageFromDataUrl: (title: string, dataUrl: string) => Promise<void>;
  importProjectJson: (rawJson: string) => Promise<void>;

  runGraphForNode: (nodeId: string) => Promise<void>;
  createChildRegion: (
    parentId: string,
    bounds: NormalizedRect,
    name?: string,
    method?: VectorisationMethod
  ) => Promise<void>;
  quickSubdivideNode: (parentId: string) => Promise<void>;
  mergeChildIntoParent: (childId: string) => void;
  deleteImageNode: (nodeId: string) => void;
  renameImageNode: (nodeId: string, nextName: string) => void;
  toggleNodeVisibility: (nodeId: string) => void;
  toggleNodeExpand: (nodeId: string) => void;
  toggleVectorLink: (vectorNodeId: string) => void;
  updateVectorDocument: (vectorNodeId: string, doc: VectorDocumentData) => void;
  togglePathVisibility: (vectorNodeId: string, pathId: string) => void;
  updateExportSettings: (patch: Partial<ExportSettings>) => void;

  updateGraphNodeParam: (
    imageNodeId: string,
    graphNodeId: string,
    key: string,
    value: number | string | boolean
  ) => void;
  moveGraphNode: (imageNodeId: string, graphNodeId: string, x: number, y: number) => void;
  addGraphNode: (imageNodeId: string, pluginId: string) => void;
  toggleDisableGraphNode: (imageNodeId: string, graphNodeId: string) => void;
  duplicateGraphNode: (imageNodeId: string, graphNodeId: string) => void;
  deleteGraphNode: (imageNodeId: string, graphNodeId: string) => void;
  connectEdge: (imageNodeId: string, edge: Omit<GraphEdge, "id">) => void;
  deleteEdge: (imageNodeId: string, edgeId: string) => void;
  triggerMagicWand: (imageNodeId: string, normX: number, normY: number) => void;
  applyAIWorkflowPlan: (imageNodeId: string, plan: AIWorkflowPlan) => Promise<void>;
}

function persist(proj: VForgeProject) {
  projectPersistence.saveLocalProject(proj);
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  project: null,
  snapshots: {},

  runGraphForNode: async (nodeId) => {
    const proj = get().project;
    if (!proj) return;
    const node = proj.imageNodes[nodeId];
    if (!node) return;
    const plugins = usePluginStore.getState().plugins;
    const snap = await executeImageNodeGraph(node, plugins);
    set((state) => ({ snapshots: { ...state.snapshots, [nodeId]: snap } }));

    if (snap.finalVector) {
      set((state) => {
        if (!state.project) return state;
        const vecNode = state.project.vectorNodes[node.vectorNodeId];
        if (!vecNode || !vecNode.linkedToRaster) return state;
        const nextProject: VForgeProject = {
          ...state.project,
          vectorNodes: {
            ...state.project.vectorNodes,
            [vecNode.id]: { ...vecNode, document: snap.finalVector! },
          },
        };
        persist(nextProject);
        return { project: nextProject };
      });
    }
  },

  bootProject: async () => {
    try {
      await usePluginStore.getState().discoverDesktopPlugins();
    } catch (err) {
      console.warn("Plugin discovery skipped during boot:", err);
    }

    let initial: VForgeProject;
    let recovered = false;
    try {
      const saved = projectPersistence.loadLocalProject();
      initial = saved ?? (await createDefaultKnightProject());
    } catch (err) {
      console.warn("Default sample load failed, booting blank workspace:", err);
      initial = createBlankProject("Untitled Artwork");
      recovered = true;
    }

    set({ project: initial, snapshots: {} });

    const ws = useWorkspaceStore.getState();
    ws.setSelectedImageNodeId(initial.rootImageNodeId);
    const rootNodes = initial.imageNodes[initial.rootImageNodeId]?.graph.nodes || [];
    ws.setSelectedGraphNodeId(rootNodes[4]?.id || rootNodes[0]?.id || null);

    for (const id of Object.keys(initial.imageNodes)) {
      try {
        await get().runGraphForNode(id);
      } catch (err) {
        console.warn(`Initial graph execution failed for ${id}:`, err);
      }
    }

    if (recovered) {
      ws.notify("Opened blank workspace (sample assets could not be preloaded)");
    }
  },

  createNewProject: async () => {
    const blank = createBlankProject("Untitled Project");
    set({ snapshots: {}, project: blank });
    persist(blank);
    const ws = useWorkspaceStore.getState();
    ws.setSelectedImageNodeId(blank.rootImageNodeId);
    const rootNodes = blank.imageNodes[blank.rootImageNodeId]?.graph.nodes || [];
    ws.setSelectedGraphNodeId(rootNodes[4]?.id || rootNodes[0]?.id || null);
    await get().runGraphForNode(blank.rootImageNodeId);
    ws.notify("Created new blank project");
  },

  closeActiveProject: async () => {
    const closedNative = await platformBridge.closeWindow();
    if (closedNative) return;
    const blank = createBlankProject("Empty Workspace");
    set({ snapshots: {}, project: blank });
    persist(blank);
    const ws = useWorkspaceStore.getState();
    ws.setSelectedImageNodeId(blank.rootImageNodeId);
    const rootNodes = blank.imageNodes[blank.rootImageNodeId]?.graph.nodes || [];
    ws.setSelectedGraphNodeId(rootNodes[0]?.id || null);
    await get().runGraphForNode(blank.rootImageNodeId);
    ws.notify("Closed active project");
  },

  selectSample: async (sampleId) => {
    set({ snapshots: {} });
    const nextProj =
      sampleId === "knight-castle"
        ? await createDefaultKnightProject()
        : await createSingleImageProject(
            (SAMPLE_ARTWORKS.find((s) => s.id === sampleId) || SAMPLE_ARTWORKS[1]).label,
            (SAMPLE_ARTWORKS.find((s) => s.id === sampleId) || SAMPLE_ARTWORKS[1]).url,
            "outline"
          );
    persist(nextProj);
    set({ project: nextProj });
    useWorkspaceStore.getState().setSelectedImageNodeId(nextProj.rootImageNodeId);
    for (const id of Object.keys(nextProj.imageNodes)) {
      await get().runGraphForNode(id);
    }
    useWorkspaceStore.getState().notify(`Loaded sample: ${nextProj.name}`);
  },

  importImageFromDataUrl: async (title, dataUrl) => {
    set({ snapshots: {} });
    const nextProj = await createSingleImageProject(title, dataUrl, "outline");
    persist(nextProj);
    set({ project: nextProj });
    useWorkspaceStore.getState().setSelectedImageNodeId(nextProj.rootImageNodeId);
    await get().runGraphForNode(nextProj.rootImageNodeId);
    useWorkspaceStore.getState().notify(`Imported ${title}`);
  },

  importProjectJson: async (rawJson) => {
    const parsed = JSON.parse(rawJson) as VForgeProject;
    if (!parsed.imageNodes || !parsed.vectorNodes) {
      throw new Error("Invalid .vforge project structure");
    }
    set({ snapshots: {}, project: parsed });
    persist(parsed);
    useWorkspaceStore.getState().setSelectedImageNodeId(parsed.rootImageNodeId);
    for (const id of Object.keys(parsed.imageNodes)) {
      await get().runGraphForNode(id);
    }
    useWorkspaceStore.getState().notify(`Opened ${parsed.name}`);
  },

  createChildRegion: async (parentId, bounds, name, method = "outline") => {
    const proj = get().project;
    if (!proj) return;
    const parent = proj.imageNodes[parentId];
    const rootNode = proj.imageNodes[proj.rootImageNodeId];
    if (!parent || !rootNode) return;

    const extracted = await extractRegionDataUrl(rootNode.sourceImageUrl, bounds, 480);
    const suffix = Date.now().toString(36).slice(-4);
    const imgId = `img-${suffix}`;
    const vecId = `vec-${suffix}`;
    const regionName = name || `${parent.name} Sub ${parent.childrenIds.length + 1}`;

    const newImgNode: ImageNode = {
      id: imgId,
      name: regionName,
      parentId,
      childrenIds: [],
      bounds,
      sourceImageUrl: extracted.dataUrl,
      vectorNodeId: vecId,
      graph: createStandardProcessingGraph(imgId, method, 5),
      metadata: { tags: ["subregion"], notes: `Subdivided from ${parent.name}` },
      history: [{ id: `h-${suffix}`, timestamp: new Date().toISOString(), action: "Region Created", detail: `Subdivided from ${parent.name}` }],
      visible: true,
      locked: false,
      opacity: 1,
      expanded: true,
    };

    const newVecNode: VectorNode = {
      id: vecId,
      name: `${regionName} Paths`,
      imageNodeId: imgId,
      parentId: parent.vectorNodeId,
      childrenIds: [],
      linkedToRaster: true,
      visible: true,
      document: { width: extracted.width, height: extracted.height, paths: [], method, totalAnchors: 0, complexityScore: 0 },
    };

    set((state) => {
      if (!state.project) return state;
      const pImg = state.project.imageNodes[parentId];
      const pVec = state.project.vectorNodes[pImg.vectorNodeId];
      const nextProj: VForgeProject = {
        ...state.project,
        updatedAt: new Date().toISOString(),
        imageNodes: {
          ...state.project.imageNodes,
          [parentId]: { ...pImg, expanded: true, childrenIds: [...pImg.childrenIds, imgId] },
          [imgId]: newImgNode,
        },
        vectorNodes: {
          ...state.project.vectorNodes,
          [pVec.id]: { ...pVec, childrenIds: [...pVec.childrenIds, vecId] },
          [vecId]: newVecNode,
        },
      };
      persist(nextProj);
      return { project: nextProj };
    });

    await get().runGraphForNode(imgId);
    const ws = useWorkspaceStore.getState();
    ws.setSelectedImageNodeId(imgId);
    ws.setActiveTool("select");
    ws.notify(`Created child region "${regionName}"`);
  },

  quickSubdivideNode: async (parentId) => {
    const parent = get().project?.imageNodes[parentId];
    if (!parent) return;
    await get().createChildRegion(parentId, {
      x: parent.bounds.x + parent.bounds.width * 0.15,
      y: parent.bounds.y + parent.bounds.height * 0.15,
      width: Math.max(0.1, parent.bounds.width * 0.7),
      height: Math.max(0.1, parent.bounds.height * 0.7),
    });
  },

  mergeChildIntoParent: (childId) => {
    const proj = get().project;
    if (!proj) return;
    const child = proj.imageNodes[childId];
    if (!child || !child.parentId) return;
    const parent = proj.imageNodes[child.parentId];
    if (!parent) return;

    const childVec = proj.vectorNodes[child.vectorNodeId];
    const parentVec = proj.vectorNodes[parent.vectorNodeId];
    const mergedPaths = childVec.document.paths.map((p, idx) => ({
      ...p,
      id: `${p.id}-merged-${Date.now()}-${idx}`,
      name: `${child.name}: ${p.name}`,
    }));

    set((state) => {
      if (!state.project) return state;
      const nextImg = { ...state.project.imageNodes };
      const nextVec = { ...state.project.vectorNodes };

      for (const gcid of child.childrenIds) {
        if (nextImg[gcid]) nextImg[gcid] = { ...nextImg[gcid], parentId: parent.id };
      }
      nextImg[parent.id] = {
        ...parent,
        childrenIds: [...parent.childrenIds.filter((id) => id !== childId), ...child.childrenIds],
        history: [
          {
            id: `h-merge-${Date.now()}`,
            timestamp: new Date().toISOString(),
            action: "Merged Child Region",
            detail: `Merged "${child.name}" (${mergedPaths.length} paths) into "${parent.name}"`,
          },
          ...parent.history,
        ],
      };
      nextVec[parentVec.id] = {
        ...parentVec,
        childrenIds: parentVec.childrenIds.filter((id) => id !== childVec.id),
        document: { ...parentVec.document, paths: [...parentVec.document.paths, ...mergedPaths] },
      };
      delete nextImg[childId];
      delete nextVec[childVec.id];
      const nextProj = { ...state.project, imageNodes: nextImg, vectorNodes: nextVec };
      persist(nextProj);
      return { project: nextProj };
    });

    useWorkspaceStore.getState().setSelectedImageNodeId(parent.id);
    useWorkspaceStore.getState().notify(`Merged "${child.name}" back into "${parent.name}"`);
  },

  deleteImageNode: (nodeId) => {
    const proj = get().project;
    if (!proj) return;
    const target = proj.imageNodes[nodeId];
    if (!target || !target.parentId) return;
    const parentId = target.parentId;

    set((state) => {
      if (!state.project) return state;
      const nextImg = { ...state.project.imageNodes };
      const nextVec = { ...state.project.vectorNodes };

      const removeRec = (id: string) => {
        const n = nextImg[id];
        if (!n) return;
        for (const cid of n.childrenIds) removeRec(cid);
        delete nextVec[n.vectorNodeId];
        delete nextImg[id];
      };
      removeRec(nodeId);

      if (nextImg[parentId]) {
        nextImg[parentId] = {
          ...nextImg[parentId],
          childrenIds: nextImg[parentId].childrenIds.filter((id) => id !== nodeId),
        };
        const pVecId = nextImg[parentId].vectorNodeId;
        if (nextVec[pVecId]) {
          nextVec[pVecId] = {
            ...nextVec[pVecId],
            childrenIds: nextVec[pVecId].childrenIds.filter((id) => id !== target.vectorNodeId),
          };
        }
      }
      const nextProj = { ...state.project, imageNodes: nextImg, vectorNodes: nextVec };
      persist(nextProj);
      return { project: nextProj };
    });

    const ws = useWorkspaceStore.getState();
    if (ws.selectedImageNodeId === nodeId) ws.setSelectedImageNodeId(parentId);
    ws.notify(`Removed region "${target.name}"`);
  },

  renameImageNode: (nodeId, nextName) =>
    set((state) => {
      if (!state.project || !state.project.imageNodes[nodeId]) return state;
      const node = state.project.imageNodes[nodeId];
      const nextProj: VForgeProject = {
        ...state.project,
        imageNodes: { ...state.project.imageNodes, [nodeId]: { ...node, name: nextName } },
        vectorNodes: {
          ...state.project.vectorNodes,
          [node.vectorNodeId]: { ...state.project.vectorNodes[node.vectorNodeId], name: `${nextName} Paths` },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    }),

  toggleNodeVisibility: (nodeId) =>
    set((state) => {
      if (!state.project || !state.project.imageNodes[nodeId]) return state;
      const node = state.project.imageNodes[nodeId];
      const nextProj = {
        ...state.project,
        imageNodes: { ...state.project.imageNodes, [nodeId]: { ...node, visible: !node.visible } },
      };
      persist(nextProj);
      return { project: nextProj };
    }),

  toggleNodeExpand: (nodeId) =>
    set((state) => {
      if (!state.project || !state.project.imageNodes[nodeId]) return state;
      const node = state.project.imageNodes[nodeId];
      return {
        project: {
          ...state.project,
          imageNodes: { ...state.project.imageNodes, [nodeId]: { ...node, expanded: !node.expanded } },
        },
      };
    }),

  toggleVectorLink: (vectorNodeId) =>
    set((state) => {
      if (!state.project || !state.project.vectorNodes[vectorNodeId]) return state;
      const vec = state.project.vectorNodes[vectorNodeId];
      const nextProj = {
        ...state.project,
        vectorNodes: {
          ...state.project.vectorNodes,
          [vectorNodeId]: { ...vec, linkedToRaster: !vec.linkedToRaster },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    }),

  updateVectorDocument: (vectorNodeId, doc) =>
    set((state) => {
      if (!state.project || !state.project.vectorNodes[vectorNodeId]) return state;
      const vec = state.project.vectorNodes[vectorNodeId];
      const nextProj = {
        ...state.project,
        vectorNodes: {
          ...state.project.vectorNodes,
          [vectorNodeId]: { ...vec, linkedToRaster: false, document: doc },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    }),

  togglePathVisibility: (vectorNodeId, pathId) =>
    set((state) => {
      if (!state.project || !state.project.vectorNodes[vectorNodeId]) return state;
      const vec = state.project.vectorNodes[vectorNodeId];
      const nextProj = {
        ...state.project,
        vectorNodes: {
          ...state.project.vectorNodes,
          [vectorNodeId]: {
            ...vec,
            document: {
              ...vec.document,
              paths: vec.document.paths.map((p) => (p.id === pathId ? { ...p, visible: !p.visible } : p)),
            },
          },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    }),

  updateExportSettings: (patch) =>
    set((state) => {
      if (!state.project) return state;
      const nextProj = {
        ...state.project,
        exportSettings: { ...state.project.exportSettings, ...patch },
      };
      persist(nextProj);
      return { project: nextProj };
    }),

  updateGraphNodeParam: (imageNodeId, graphNodeId, key, value) => {
    set((state) => {
      if (!state.project || !state.project.imageNodes[imageNodeId]) return state;
      const node = state.project.imageNodes[imageNodeId];
      const nextProj = {
        ...state.project,
        imageNodes: {
          ...state.project.imageNodes,
          [imageNodeId]: {
            ...node,
            graph: {
              ...node.graph,
              nodes: node.graph.nodes.map((gn) =>
                gn.id === graphNodeId ? { ...gn, params: { ...gn.params, [key]: value } } : gn
              ),
            },
          },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    });
    void get().runGraphForNode(imageNodeId);
  },

  moveGraphNode: (imageNodeId, graphNodeId, x, y) =>
    set((state) => {
      if (!state.project || !state.project.imageNodes[imageNodeId]) return state;
      const node = state.project.imageNodes[imageNodeId];
      return {
        project: {
          ...state.project,
          imageNodes: {
            ...state.project.imageNodes,
            [imageNodeId]: {
              ...node,
              graph: {
                ...node.graph,
                nodes: node.graph.nodes.map((gn) =>
                  gn.id === graphNodeId ? { ...gn, position: { x, y } } : gn
                ),
              },
            },
          },
        },
      };
    }),

  addGraphNode: (imageNodeId, pluginId) => {
    const plugin = usePluginStore.getState().plugins[pluginId];
    if (!plugin) return;
    const params: Record<string, number | string | boolean> = {};
    for (const pr of plugin.parameters) params[pr.key] = pr.defaultValue;
    const newId = `${imageNodeId}-gn-${Date.now().toString(36).slice(-4)}`;

    set((state) => {
      if (!state.project || !state.project.imageNodes[imageNodeId]) return state;
      const node = state.project.imageNodes[imageNodeId];
      const maxX = Math.max(120, ...node.graph.nodes.map((n) => n.position.x));
      const newNode: GraphNode = {
        id: newId,
        pluginId,
        label: plugin.name,
        position: { x: Math.min(maxX, 680), y: 125 },
        disabled: false,
        params,
      };
      const nextProj = {
        ...state.project,
        imageNodes: {
          ...state.project.imageNodes,
          [imageNodeId]: {
            ...node,
            graph: { ...node.graph, nodes: [...node.graph.nodes, newNode] },
            history: [
              { id: `h-${Date.now()}`, timestamp: new Date().toISOString(), action: "Added Graph Node", detail: `Inserted ${plugin.name} (${plugin.category})` },
              ...node.history,
            ],
          },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    });

    useWorkspaceStore.getState().setSelectedGraphNodeId(newId);
    void get().runGraphForNode(imageNodeId);
  },

  toggleDisableGraphNode: (imageNodeId, graphNodeId) => {
    set((state) => {
      if (!state.project || !state.project.imageNodes[imageNodeId]) return state;
      const node = state.project.imageNodes[imageNodeId];
      const nextProj = {
        ...state.project,
        imageNodes: {
          ...state.project.imageNodes,
          [imageNodeId]: {
            ...node,
            graph: {
              ...node.graph,
              nodes: node.graph.nodes.map((gn) =>
                gn.id === graphNodeId ? { ...gn, disabled: !gn.disabled } : gn
              ),
            },
          },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    });
    void get().runGraphForNode(imageNodeId);
  },

  duplicateGraphNode: (imageNodeId, graphNodeId) => {
    let dupId = "";
    set((state) => {
      if (!state.project || !state.project.imageNodes[imageNodeId]) return state;
      const node = state.project.imageNodes[imageNodeId];
      const orig = node.graph.nodes.find((n) => n.id === graphNodeId);
      if (!orig) return state;
      dupId = `${graphNodeId}-dup-${Date.now().toString(36).slice(-3)}`;
      const dup: GraphNode = {
        ...orig,
        id: dupId,
        label: `${orig.label} Copy`,
        position: { x: orig.position.x + 30, y: orig.position.y + 42 },
        params: { ...orig.params },
      };
      const nextProj = {
        ...state.project,
        imageNodes: {
          ...state.project.imageNodes,
          [imageNodeId]: { ...node, graph: { ...node.graph, nodes: [...node.graph.nodes, dup] } },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    });
    if (dupId) useWorkspaceStore.getState().setSelectedGraphNodeId(dupId);
    void get().runGraphForNode(imageNodeId);
  },

  deleteGraphNode: (imageNodeId, graphNodeId) => {
    set((state) => {
      if (!state.project || !state.project.imageNodes[imageNodeId]) return state;
      const node = state.project.imageNodes[imageNodeId];
      const nextProj = {
        ...state.project,
        imageNodes: {
          ...state.project.imageNodes,
          [imageNodeId]: {
            ...node,
            graph: {
              ...node.graph,
              nodes: node.graph.nodes.filter((gn) => gn.id !== graphNodeId),
              edges: node.graph.edges.filter((e) => e.sourceNodeId !== graphNodeId && e.targetNodeId !== graphNodeId),
            },
          },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    });
    void get().runGraphForNode(imageNodeId);
  },

  connectEdge: (imageNodeId, edge) => {
    set((state) => {
      if (!state.project || !state.project.imageNodes[imageNodeId]) return state;
      const node = state.project.imageNodes[imageNodeId];
      const nextProj = {
        ...state.project,
        imageNodes: {
          ...state.project.imageNodes,
          [imageNodeId]: {
            ...node,
            graph: {
              ...node.graph,
              edges: [
                ...node.graph.edges.filter(
                  (e) => !(e.targetNodeId === edge.targetNodeId && e.targetPortId === edge.targetPortId)
                ),
                { ...edge, id: `edge-${Date.now().toString(36)}` },
              ],
            },
          },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    });
    void get().runGraphForNode(imageNodeId);
  },

  deleteEdge: (imageNodeId, edgeId) => {
    set((state) => {
      if (!state.project || !state.project.imageNodes[imageNodeId]) return state;
      const node = state.project.imageNodes[imageNodeId];
      const nextProj = {
        ...state.project,
        imageNodes: {
          ...state.project.imageNodes,
          [imageNodeId]: {
            ...node,
            graph: { ...node.graph, edges: node.graph.edges.filter((e) => e.id !== edgeId) },
          },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    });
    void get().runGraphForNode(imageNodeId);
  },

  triggerMagicWand: (imageNodeId, normX, normY) => {
    const targetNode = get().project?.imageNodes[imageNodeId];
    if (!targetNode) return;
    const existing = targetNode.graph.nodes.find((n) => n.pluginId === "selection.magic_wand");

    if (!existing) {
      const id = `${imageNodeId}-wand-${Date.now().toString(36).slice(-3)}`;
      const wandNode: GraphNode = {
        id,
        pluginId: "selection.magic_wand",
        label: "Magic Wand Mask",
        position: { x: 440, y: 148 },
        disabled: false,
        params: { seedX: normX, seedY: normY, tolerance: 28 },
      };
      const inputNode = targetNode.graph.nodes[0];
      set((state) => {
        if (!state.project) return state;
        const n = state.project.imageNodes[imageNodeId];
        return {
          project: {
            ...state.project,
            imageNodes: {
              ...state.project.imageNodes,
              [imageNodeId]: {
                ...n,
                graph: {
                  ...n.graph,
                  nodes: [...n.graph.nodes, wandNode],
                  edges: inputNode
                    ? [
                        ...n.graph.edges,
                        { id: `e-wand-${Date.now()}`, sourceNodeId: inputNode.id, sourcePortId: "image", targetNodeId: id, targetPortId: "image", dataType: "RasterImage" },
                      ]
                    : n.graph.edges,
                },
              },
            },
          },
        };
      });
      useWorkspaceStore.getState().setSelectedGraphNodeId(id);
    } else {
      set((state) => {
        if (!state.project) return state;
        const n = state.project.imageNodes[imageNodeId];
        return {
          project: {
            ...state.project,
            imageNodes: {
              ...state.project.imageNodes,
              [imageNodeId]: {
                ...n,
                graph: {
                  ...n.graph,
                  nodes: n.graph.nodes.map((gn) =>
                    gn.id === existing.id ? { ...gn, params: { ...gn.params, seedX: normX, seedY: normY } } : gn
                  ),
                },
              },
            },
          },
        };
      });
    }
    void get().runGraphForNode(imageNodeId);
    useWorkspaceStore.getState().notify("Generated Magic Wand SelectionMask");
  },

  applyAIWorkflowPlan: async (imageNodeId, plan) => {
    const proj = get().project;
    if (!proj || !proj.imageNodes[imageNodeId]) return;

    get().updateExportSettings({
      profile: plan.targetProfile,
      strokeOnly: plan.targetProfile === "Laser Cutting" || plan.targetProfile === "CNC",
    });

    set((state) => {
      if (!state.project) return state;
      const node = state.project.imageNodes[imageNodeId];
      const nextNodes = node.graph.nodes.map((gn) => {
        const adj = plan.graphAdjustments.find((a) => a.pluginId === gn.pluginId);
        if (!adj) {
          if (gn.pluginId === "vector.trace_svg") {
            return { ...gn, params: { ...gn.params, method: plan.vectorMethod } };
          }
          return gn;
        }
        let parsedParams: Record<string, number | string | boolean> = {};
        try {
          parsedParams = JSON.parse(adj.paramsJson);
        } catch {
          parsedParams = {};
        }
        return {
          ...gn,
          disabled: adj.action === "disable",
          params: { ...gn.params, ...parsedParams },
        };
      });

      const nextProj = {
        ...state.project,
        imageNodes: {
          ...state.project.imageNodes,
          [imageNodeId]: {
            ...node,
            graph: { ...node.graph, nodes: nextNodes },
            history: [
              { id: `h-ai-${Date.now()}`, timestamp: new Date().toISOString(), action: `AI Workflow (${plan.targetProfile})`, detail: plan.explanation },
              ...node.history,
            ],
          },
        },
      };
      persist(nextProj);
      return { project: nextProj };
    });

    await get().runGraphForNode(imageNodeId);

    const pb = proj.imageNodes[imageNodeId].bounds;
    for (const sr of plan.suggestedRegions) {
      await get().createChildRegion(
        imageNodeId,
        {
          x: Math.max(0, Math.min(0.95, pb.x + sr.x * pb.width)),
          y: Math.max(0, Math.min(0.95, pb.y + sr.y * pb.height)),
          width: Math.max(0.05, Math.min(1, sr.width * pb.width)),
          height: Math.max(0.05, Math.min(1, sr.height * pb.height)),
        },
        sr.name,
        plan.vectorMethod
      );
    }

    useWorkspaceStore.getState().notify(`Applied AI workflow for ${plan.targetProfile}`);
  },
}));
