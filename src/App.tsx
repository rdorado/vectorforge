import React, { useCallback, useEffect, useState } from "react";
import { TopBar } from "./components/TopBar";
import { ProjectExplorer, type CompositionScope } from "./components/ProjectExplorer";
import { StudioCanvas } from "./components/StudioCanvas";
import { PropertiesPanel } from "./components/PropertiesPanel";
import { NodeGraphWorkspace } from "./components/NodeGraphWorkspace";
import { PluginManagerModal } from "./components/PluginManagerModal";
import { ArchitectureModal } from "./components/ArchitectureModal";
import {
  SAMPLE_ARTWORKS,
  createDefaultKnightProject,
  createSingleImageProject,
  createStandardProcessingGraph,
} from "./data/defaultProject";
import { BUILTIN_PLUGINS } from "./engine/pluginRegistry";
import { executeImageNodeGraph } from "./engine/graphExecutor";
import {
  extractRegionDataUrl,
  serializeVectorDocumentToSvg,
} from "./engine/imageProcessing";
import type {
  ActiveCanvasTool,
  CanvasViewMode,
  ExportSettings,
  GraphEdge,
  GraphExecutionSnapshot,
  GraphNode,
  ImageNode,
  NormalizedRect,
  PluginManifest,
  VForgeProject,
  VectorDocumentData,
  VectorNode,
  VectorisationMethod,
} from "./types/vectorforge";

const STORAGE_KEY = "vectorforge_active_project_v1";

export default function App() {
  const [project, setProject] = useState<VForgeProject | null>(null);
  const [plugins, setPlugins] = useState<Record<string, PluginManifest>>(() => {
    const map: Record<string, PluginManifest> = {};
    for (const p of BUILTIN_PLUGINS) map[p.id] = p;
    return map;
  });

  const [selectedImageNodeId, setSelectedImageNodeId] = useState<string>("img-root");
  const [selectedGraphNodeId, setSelectedGraphNodeId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Record<string, GraphExecutionSnapshot>>({});

  const [viewMode, setViewMode] = useState<CanvasViewMode>("overlay");
  const [activeTool, setActiveTool] = useState<ActiveCanvasTool>("select");
  const [scope, setScope] = useState<CompositionScope>("composite");

  const [showPluginsModal, setShowPluginsModal] = useState(false);
  const [showArchitectureModal, setShowArchitectureModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  const runGraphForNode = useCallback(
    async (proj: VForgeProject, nodeId: string, pluginMap: Record<string, PluginManifest>) => {
      const node = proj.imageNodes[nodeId];
      if (!node) return;
      const snap = await executeImageNodeGraph(node, pluginMap);
      setSnapshots((prev) => ({ ...prev, [nodeId]: snap }));

      if (snap.finalVector) {
        setProject((curr) => {
          if (!curr) return curr;
          const vecNode = curr.vectorNodes[node.vectorNodeId];
          if (!vecNode || !vecNode.linkedToRaster) return curr;
          return {
            ...curr,
            vectorNodes: {
              ...curr.vectorNodes,
              [vecNode.id]: {
                ...vecNode,
                document: snap.finalVector!,
              },
            },
          };
        });
      }
    },
    []
  );

  // Initialize workspace (restore from localStorage or build Knight & Castle default)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as VForgeProject;
          if (parsed && parsed.imageNodes && parsed.rootImageNodeId) {
            if (!active) return;
            setProject(parsed);
            setSelectedImageNodeId(parsed.rootImageNodeId);
            const firstGraphNode =
              parsed.imageNodes[parsed.rootImageNodeId]?.graph.nodes[1]?.id || null;
            setSelectedGraphNodeId(firstGraphNode);
            for (const id of Object.keys(parsed.imageNodes)) {
              await runGraphForNode(parsed, id, plugins);
            }
            return;
          }
        }
      } catch {
        // Fallback to default project
      }

      const def = await createDefaultKnightProject();
      if (!active) return;
      setProject(def);
      setSelectedImageNodeId(def.rootImageNodeId);
      setSelectedGraphNodeId(def.imageNodes[def.rootImageNodeId].graph.nodes[4]?.id || null);
      for (const id of Object.keys(def.imageNodes)) {
        await runGraphForNode(def, id, plugins);
      }
    })();

    return () => {
      active = false;
    };
  }, []); // run once on boot

  // Persist project changes safely to localStorage
  useEffect(() => {
    if (!project) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore quota exceeded for very large uploaded images
    }
  }, [project]);

  // Keep selectedGraphNodeId valid when switching ImageNodes
  useEffect(() => {
    if (!project) return;
    const imgNode = project.imageNodes[selectedImageNodeId];
    if (!imgNode) return;
    const exists = imgNode.graph.nodes.some((n) => n.id === selectedGraphNodeId);
    if (!exists) {
      const traceNode = imgNode.graph.nodes.find((n) => n.pluginId === "vector.trace_svg");
      setSelectedGraphNodeId(traceNode?.id || imgNode.graph.nodes[0]?.id || null);
    }
  }, [selectedImageNodeId, project, selectedGraphNodeId]);

  if (!project) {
    return (
      <div className="h-screen w-screen bg-[#0F1115] flex items-center justify-center text-sm text-slate-300">
        Initializing VectorForge Workspace…
      </div>
    );
  }

  const rootImageNode = project.imageNodes[project.rootImageNodeId];
  const selectedImageNode =
    project.imageNodes[selectedImageNodeId] || rootImageNode;
  const selectedVectorNode = project.vectorNodes[selectedImageNode.vectorNodeId];
  const selectedGraphNode =
    selectedImageNode.graph.nodes.find((n) => n.id === selectedGraphNodeId) || null;

  const updateProjectNode = (
    nodeId: string,
    updater: (n: ImageNode) => ImageNode,
    rerun = true
  ) => {
    setProject((prev) => {
      if (!prev) return prev;
      const target = prev.imageNodes[nodeId];
      if (!target) return prev;
      const nextNode = updater(target);
      const nextProj: VForgeProject = {
        ...prev,
        updatedAt: new Date().toISOString(),
        imageNodes: { ...prev.imageNodes, [nodeId]: nextNode },
      };
      if (rerun) {
        queueMicrotask(() => runGraphForNode(nextProj, nodeId, plugins));
      }
      return nextProj;
    });
  };

  // Sample switcher & image import
  const handleSelectSample = async (sampleId: string) => {
    setSnapshots({});
    let nextProj: VForgeProject;
    if (sampleId === "knight-castle") {
      nextProj = await createDefaultKnightProject();
    } else {
      const sample = SAMPLE_ARTWORKS.find((s) => s.id === sampleId) || SAMPLE_ARTWORKS[1];
      nextProj = await createSingleImageProject(sample.label, sample.url, "outline");
    }
    setProject(nextProj);
    setSelectedImageNodeId(nextProj.rootImageNodeId);
    for (const id of Object.keys(nextProj.imageNodes)) {
      await runGraphForNode(nextProj, id, plugins);
    }
    notify(`Loaded sample: ${nextProj.name}`);
  };

  const handleUploadImage = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
      if (!dataUrl) return;
      setSnapshots({});
      const nextProj = await createSingleImageProject(
        file.name.replace(/\.[^.]+$/, ""),
        dataUrl,
        "outline"
      );
      setProject(nextProj);
      setSelectedImageNodeId(nextProj.rootImageNodeId);
      await runGraphForNode(nextProj, nextProj.rootImageNodeId, plugins);
      notify(`Imported ${file.name}`);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProject = () => {
    const json = JSON.stringify(project, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.vforge`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Saved .vforge project package");
  };

  const handleImportProject = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || "")) as VForgeProject;
        if (!parsed.imageNodes || !parsed.vectorNodes) {
          throw new Error("Invalid .vforge file");
        }
        setSnapshots({});
        setProject(parsed);
        setSelectedImageNodeId(parsed.rootImageNodeId);
        for (const id of Object.keys(parsed.imageNodes)) {
          await runGraphForNode(parsed, id, plugins);
        }
        notify(`Opened ${parsed.name}`);
      } catch {
        notify("Failed to parse .vforge project file");
      }
    };
    reader.readAsText(file);
  };

  // Tree Operations
  const createChildRegion = async (
    parentId: string,
    bounds: NormalizedRect,
    name?: string,
    method: VectorisationMethod = "outline"
  ) => {
    const parent = project.imageNodes[parentId];
    if (!parent) return;

    const extracted = await extractRegionDataUrl(
      rootImageNode.sourceImageUrl,
      bounds,
      480
    );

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
      metadata: {
        tags: ["subregion"],
        notes: `Subdivided from ${parent.name}`,
      },
      history: [
        {
          id: `h-${suffix}`,
          timestamp: new Date().toISOString(),
          action: "Region Created",
          detail: `Subdivided from ${parent.name}`,
        },
      ],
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
      document: {
        width: extracted.width,
        height: extracted.height,
        paths: [],
        method,
        totalAnchors: 0,
        complexityScore: 0,
      },
    };

    setProject((prev) => {
      if (!prev) return prev;
      const pImg = prev.imageNodes[parentId];
      const pVec = prev.vectorNodes[pImg.vectorNodeId];
      const nextProj: VForgeProject = {
        ...prev,
        imageNodes: {
          ...prev.imageNodes,
          [parentId]: {
            ...pImg,
            expanded: true,
            childrenIds: [...pImg.childrenIds, imgId],
          },
          [imgId]: newImgNode,
        },
        vectorNodes: {
          ...prev.vectorNodes,
          [pVec.id]: {
            ...pVec,
            childrenIds: [...pVec.childrenIds, vecId],
          },
          [vecId]: newVecNode,
        },
      };
      queueMicrotask(() => runGraphForNode(nextProj, imgId, plugins));
      return nextProj;
    });

    setSelectedImageNodeId(imgId);
    setActiveTool("select");
    notify(`Created child region "${regionName}"`);
  };

  const handleQuickCreateChild = (parentId: string) => {
    const parent = project.imageNodes[parentId];
    if (!parent) return;
    const insetX = parent.bounds.width * 0.15;
    const insetY = parent.bounds.height * 0.15;
    createChildRegion(parentId, {
      x: parent.bounds.x + insetX,
      y: parent.bounds.y + insetY,
      width: Math.max(0.1, parent.bounds.width * 0.7),
      height: Math.max(0.1, parent.bounds.height * 0.7),
    });
  };

  const handleMergeChildIntoParent = (childId: string) => {
    const child = project.imageNodes[childId];
    if (!child || !child.parentId) return;
    const parent = project.imageNodes[child.parentId];
    if (!parent) return;

    const childVec = project.vectorNodes[child.vectorNodeId];
    const parentVec = project.vectorNodes[parent.vectorNodeId];

    // Map child vector paths into parent document coordinate space
    const mergedPaths = childVec.document.paths.map((p, idx) => ({
      ...p,
      id: `${p.id}-merged-${Date.now()}-${idx}`,
      name: `${child.name}: ${p.name}`,
    }));

    setProject((prev) => {
      if (!prev) return prev;
      const nextImgNodes = { ...prev.imageNodes };
      const nextVecNodes = { ...prev.vectorNodes };

      // Reparent grandchildren if any
      for (const gcid of child.childrenIds) {
        if (nextImgNodes[gcid]) {
          nextImgNodes[gcid] = { ...nextImgNodes[gcid], parentId: parent.id };
        }
      }

      nextImgNodes[parent.id] = {
        ...parent,
        childrenIds: [
          ...parent.childrenIds.filter((id) => id !== childId),
          ...child.childrenIds,
        ],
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

      nextVecNodes[parentVec.id] = {
        ...parentVec,
        childrenIds: parentVec.childrenIds.filter((id) => id !== childVec.id),
        document: {
          ...parentVec.document,
          paths: [...parentVec.document.paths, ...mergedPaths],
        },
      };

      delete nextImgNodes[childId];
      delete nextVecNodes[childVec.id];

      return { ...prev, imageNodes: nextImgNodes, vectorNodes: nextVecNodes };
    });

    setSelectedImageNodeId(parent.id);
    notify(`Merged "${child.name}" back into "${parent.name}"`);
  };

  const handleDeleteNode = (nodeId: string) => {
    const target = project.imageNodes[nodeId];
    if (!target || !target.parentId) return;
    const parentId = target.parentId;

    setProject((prev) => {
      if (!prev) return prev;
      const nextImg = { ...prev.imageNodes };
      const nextVec = { ...prev.vectorNodes };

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
            childrenIds: nextVec[pVecId].childrenIds.filter(
              (id) => id !== target.vectorNodeId
            ),
          };
        }
      }
      return { ...prev, imageNodes: nextImg, vectorNodes: nextVec };
    });

    if (selectedImageNodeId === nodeId) {
      setSelectedImageNodeId(parentId);
    }
    notify(`Removed region "${target.name}"`);
  };

  // Graph Editing Handlers
  const handleUpdateGraphNodeParam = (
    graphNodeId: string,
    key: string,
    value: number | string | boolean
  ) => {
    updateProjectNode(selectedImageNode.id, (node) => ({
      ...node,
      graph: {
        ...node.graph,
        nodes: node.graph.nodes.map((gn) =>
          gn.id === graphNodeId
            ? { ...gn, params: { ...gn.params, [key]: value } }
            : gn
        ),
      },
    }));
  };

  const handleMoveGraphNode = (nodeId: string, x: number, y: number) => {
    updateProjectNode(
      selectedImageNode.id,
      (node) => ({
        ...node,
        graph: {
          ...node.graph,
          nodes: node.graph.nodes.map((gn) =>
            gn.id === nodeId ? { ...gn, position: { x, y } } : gn
          ),
        },
      }),
      false
    );
  };

  const handleAddGraphNode = (pluginId: string) => {
    const plugin = plugins[pluginId];
    if (!plugin) return;
    const params: Record<string, number | string | boolean> = {};
    for (const pr of plugin.parameters) params[pr.key] = pr.defaultValue;

    const newId = `${selectedImageNode.id}-gn-${Date.now().toString(36).slice(-4)}`;
    const maxX = Math.max(
      120,
      ...selectedImageNode.graph.nodes.map((n) => n.position.x)
    );
    const newNode: GraphNode = {
      id: newId,
      pluginId,
      label: plugin.name,
      position: { x: Math.min(maxX, 680), y: 125 },
      disabled: false,
      params,
    };

    updateProjectNode(selectedImageNode.id, (node) => ({
      ...node,
      graph: {
        ...node.graph,
        nodes: [...node.graph.nodes, newNode],
      },
      history: [
        {
          id: `h-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: "Added Graph Node",
          detail: `Inserted ${plugin.name} (${plugin.category})`,
        },
        ...node.history,
      ],
    }));
    setSelectedGraphNodeId(newId);
  };

  const handleToggleDisableGraphNode = (graphNodeId: string) => {
    updateProjectNode(selectedImageNode.id, (node) => ({
      ...node,
      graph: {
        ...node.graph,
        nodes: node.graph.nodes.map((gn) =>
          gn.id === graphNodeId ? { ...gn, disabled: !gn.disabled } : gn
        ),
      },
    }));
  };

  const handleDuplicateGraphNode = (graphNodeId: string) => {
    const orig = selectedImageNode.graph.nodes.find((n) => n.id === graphNodeId);
    if (!orig) return;
    const dupId = `${graphNodeId}-dup-${Date.now().toString(36).slice(-3)}`;
    const dup: GraphNode = {
      ...orig,
      id: dupId,
      label: `${orig.label} Copy`,
      position: { x: orig.position.x + 30, y: orig.position.y + 42 },
      params: { ...orig.params },
    };
    updateProjectNode(selectedImageNode.id, (node) => ({
      ...node,
      graph: { ...node.graph, nodes: [...node.graph.nodes, dup] },
    }));
    setSelectedGraphNodeId(dupId);
  };

  const handleDeleteGraphNode = (graphNodeId: string) => {
    updateProjectNode(selectedImageNode.id, (node) => ({
      ...node,
      graph: {
        ...node.graph,
        nodes: node.graph.nodes.filter((gn) => gn.id !== graphNodeId),
        edges: node.graph.edges.filter(
          (e) => e.sourceNodeId !== graphNodeId && e.targetNodeId !== graphNodeId
        ),
      },
    }));
  };

  const handleConnectEdge = (edge: Omit<GraphEdge, "id">) => {
    updateProjectNode(selectedImageNode.id, (node) => ({
      ...node,
      graph: {
        ...node.graph,
        edges: [
          // Replace existing edge on the same target input port
          ...node.graph.edges.filter(
            (e) =>
              !(
                e.targetNodeId === edge.targetNodeId &&
                e.targetPortId === edge.targetPortId
              )
          ),
          { ...edge, id: `edge-${Date.now().toString(36)}` },
        ],
      },
    }));
  };

  const handleDeleteEdge = (edgeId: string) => {
    updateProjectNode(selectedImageNode.id, (node) => ({
      ...node,
      graph: {
        ...node.graph,
        edges: node.graph.edges.filter((e) => e.id !== edgeId),
      },
    }));
  };

  // Magic Wand Selection
  const handleMagicWandClick = async (nodeId: string, normX: number, normY: number) => {
    const targetNode = project.imageNodes[nodeId];
    if (!targetNode) return;
    let wandNode = targetNode.graph.nodes.find((n) => n.pluginId === "selection.magic_wand");
    if (!wandNode) {
      const id = `${nodeId}-wand-${Date.now().toString(36).slice(-3)}`;
      wandNode = {
        id,
        pluginId: "selection.magic_wand",
        label: "Magic Wand Mask",
        position: { x: 440, y: 148 },
        disabled: false,
        params: { seedX: normX, seedY: normY, tolerance: 28 },
      };
      const inputNode = targetNode.graph.nodes[0];
      updateProjectNode(nodeId, (n) => ({
        ...n,
        graph: {
          ...n.graph,
          nodes: [...n.graph.nodes, wandNode!],
          edges: inputNode
            ? [
                ...n.graph.edges,
                {
                  id: `e-wand-${Date.now()}`,
                  sourceNodeId: inputNode.id,
                  sourcePortId: "image",
                  targetNodeId: id,
                  targetPortId: "image",
                  dataType: "RasterImage",
                },
              ]
            : n.graph.edges,
        },
      }));
      setSelectedGraphNodeId(id);
    } else {
      updateProjectNode(nodeId, (n) => ({
        ...n,
        graph: {
          ...n.graph,
          nodes: n.graph.nodes.map((gn) =>
            gn.id === wandNode!.id
              ? { ...gn, params: { ...gn.params, seedX: normX, seedY: normY } }
              : gn
          ),
        },
      }));
    }
    notify("Generated Magic Wand SelectionMask");
  };

  // Export SVG
  const handleExportSvg = (nodeOnly = false) => {
    const vecDoc = selectedVectorNode.document;
    const svg = serializeVectorDocumentToSvg(
      vecDoc,
      project.exportSettings.strokeOnly,
      nodeOnly ? selectedImageNode.name : project.name
    );
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedImageNode.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${selectedImageNode.name}.svg (${project.exportSettings.profile})`);
  };

  // Tree summary string for AI context
  const buildTreeSummary = (id = project.rootImageNodeId, depth = 0): string => {
    const n = project.imageNodes[id];
    if (!n) return "";
    const line = `${"  ".repeat(depth)}- ${n.name} (${Math.round(n.bounds.width * 100)}%x${Math.round(n.bounds.height * 100)}%)`;
    const children = n.childrenIds.map((c) => buildTreeSummary(c, depth + 1)).filter(Boolean);
    return [line, ...children].join("\n");
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0F1115] text-slate-100">
      <TopBar
        projectName={project.name}
        onSelectSample={handleSelectSample}
        onUploadImage={handleUploadImage}
        onImportProject={handleImportProject}
        onSaveProject={handleSaveProject}
        onOpenPlugins={() => setShowPluginsModal(true)}
        onOpenArchitecture={() => setShowArchitectureModal(true)}
        onExportSvg={() => handleExportSvg(false)}
      />

      {/* Main 3-Column Studio Workspace */}
      <main className="flex-1 min-h-0 flex">
        <ProjectExplorer
          rootImageNodeId={project.rootImageNodeId}
          rootVectorNodeId={project.rootVectorNodeId}
          imageNodes={project.imageNodes}
          vectorNodes={project.vectorNodes}
          selectedImageNodeId={selectedImageNode.id}
          scope={scope}
          onChangeScope={setScope}
          onSelectImageNode={setSelectedImageNodeId}
          onToggleExpand={(id) =>
            updateProjectNode(id, (n) => ({ ...n, expanded: !n.expanded }), false)
          }
          onToggleVisibility={(id) =>
            updateProjectNode(id, (n) => ({ ...n, visible: !n.visible }), false)
          }
          onCreateChildRegion={handleQuickCreateChild}
          onMergeChildIntoParent={handleMergeChildIntoParent}
          onDeleteNode={handleDeleteNode}
          onRenameNode={(id, nextName) =>
            updateProjectNode(id, (n) => ({ ...n, name: nextName }), false)
          }
          onToggleVectorLink={(vecId) =>
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    vectorNodes: {
                      ...prev.vectorNodes,
                      [vecId]: {
                        ...prev.vectorNodes[vecId],
                        linkedToRaster: !prev.vectorNodes[vecId].linkedToRaster,
                      },
                    },
                  }
                : prev
            )
          }
        />

        <StudioCanvas
          rootImageNode={rootImageNode}
          selectedImageNode={selectedImageNode}
          imageNodes={project.imageNodes}
          vectorNodes={project.vectorNodes}
          snapshots={snapshots}
          viewMode={viewMode}
          activeTool={activeTool}
          scope={scope}
          rootWidth={project.rootWidth}
          rootHeight={project.rootHeight}
          onChangeViewMode={setViewMode}
          onChangeTool={setActiveTool}
          onSelectImageNode={setSelectedImageNodeId}
          onCreateRegionFromRect={(parentId, rect) => createChildRegion(parentId, rect)}
          onMagicWandClick={handleMagicWandClick}
          onUpdateVectorDocument={(vecId, doc: VectorDocumentData) =>
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    vectorNodes: {
                      ...prev.vectorNodes,
                      [vecId]: {
                        ...prev.vectorNodes[vecId],
                        linkedToRaster: false, // manual Bezier edits preserve lock
                        document: doc,
                      },
                    },
                  }
                : prev
            )
          }
        />

        <PropertiesPanel
          selectedImageNode={selectedImageNode}
          selectedVectorNode={selectedVectorNode}
          selectedGraphNode={selectedGraphNode}
          plugins={plugins}
          snapshot={snapshots[selectedImageNode.id]}
          exportSettings={project.exportSettings}
          treeSummary={buildTreeSummary()}
          onUpdateGraphNodeParam={handleUpdateGraphNodeParam}
          onUpdateExportSettings={(patch: Partial<ExportSettings>) =>
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    exportSettings: { ...prev.exportSettings, ...patch },
                  }
                : prev
            )
          }
          onQuickVectorMethod={(method) => {
            const traceNode = selectedImageNode.graph.nodes.find(
              (n) => n.pluginId === "vector.trace_svg"
            );
            if (traceNode) {
              handleUpdateGraphNodeParam(traceNode.id, "method", method);
            }
          }}
          onTogglePathVisibility={(pathId) =>
            setProject((prev) => {
              if (!prev) return prev;
              const vec = prev.vectorNodes[selectedVectorNode.id];
              return {
                ...prev,
                vectorNodes: {
                  ...prev.vectorNodes,
                  [vec.id]: {
                    ...vec,
                    document: {
                      ...vec.document,
                      paths: vec.document.paths.map((p) =>
                        p.id === pathId ? { ...p, visible: !p.visible } : p
                      ),
                    },
                  },
                },
              };
            })
          }
          onApplyDetectedRegions={async (regions) => {
            const pb = selectedImageNode.bounds;
            for (const r of regions) {
              const mappedBounds: NormalizedRect = {
                x: Math.max(0, Math.min(0.95, pb.x + r.x * pb.width)),
                y: Math.max(0, Math.min(0.95, pb.y + r.y * pb.height)),
                width: Math.max(0.05, Math.min(1, r.width * pb.width)),
                height: Math.max(0.05, Math.min(1, r.height * pb.height)),
              };
              await createChildRegion(
                selectedImageNode.id,
                mappedBounds,
                r.name,
                r.suggestedVectorMethod
              );
            }
            notify(`Added ${regions.length} AI-detected regions`);
          }}
          onApplyAIWorkflowPlan={async (plan) => {
            // 1. Update export settings
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    exportSettings: {
                      ...prev.exportSettings,
                      profile: plan.targetProfile,
                      strokeOnly:
                        plan.targetProfile === "Laser Cutting" ||
                        plan.targetProfile === "CNC",
                    },
                  }
                : prev
            );

            // 2. Configure matching graph nodes
            updateProjectNode(selectedImageNode.id, (node) => {
              const nextNodes = node.graph.nodes.map((gn) => {
                const adj = plan.graphAdjustments.find(
                  (a) => a.pluginId === gn.pluginId
                );
                if (!adj) {
                  if (gn.pluginId === "vector.trace_svg") {
                    return {
                      ...gn,
                      params: { ...gn.params, method: plan.vectorMethod },
                    };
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
                  disabled: adj.action === "disable" ? true : false,
                  params: { ...gn.params, ...parsedParams },
                };
              });

              return {
                ...node,
                graph: { ...node.graph, nodes: nextNodes },
                history: [
                  {
                    id: `h-ai-${Date.now()}`,
                    timestamp: new Date().toISOString(),
                    action: `AI Workflow (${plan.targetProfile})`,
                    detail: plan.explanation,
                  },
                  ...node.history,
                ],
              };
            });

            // 3. Create any AI suggested child regions
            const pb = selectedImageNode.bounds;
            for (const sr of plan.suggestedRegions) {
              await createChildRegion(
                selectedImageNode.id,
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
            notify(`Applied AI workflow for ${plan.targetProfile}`);
          }}
          onExportRegionSvg={() => handleExportSvg(true)}
        />
      </main>

      {/* Bottom Panel: ComfyUI-style Processing Graph */}
      <NodeGraphWorkspace
        imageNodeName={selectedImageNode.name}
        graph={selectedImageNode.graph}
        plugins={plugins}
        selectedGraphNodeId={selectedGraphNodeId}
        snapshot={snapshots[selectedImageNode.id]}
        onSelectGraphNode={setSelectedGraphNodeId}
        onMoveGraphNode={handleMoveGraphNode}
        onAddGraphNode={handleAddGraphNode}
        onToggleDisableGraphNode={handleToggleDisableGraphNode}
        onDuplicateGraphNode={handleDuplicateGraphNode}
        onDeleteGraphNode={handleDeleteGraphNode}
        onConnectEdge={handleConnectEdge}
        onDeleteEdge={handleDeleteEdge}
        onRunGraph={() => runGraphForNode(project, selectedImageNode.id, plugins)}
      />

      {showPluginsModal && (
        <PluginManagerModal
          plugins={plugins}
          onClose={() => setShowPluginsModal(false)}
          onTogglePlugin={(id) => {
            setPlugins((prev) => ({
              ...prev,
              [id]: { ...prev[id], enabled: !prev[id].enabled },
            }));
          }}
          onInstallPlugin={(manifest) => {
            setPlugins((prev) => ({ ...prev, [manifest.id]: manifest }));
            notify(`Installed plugin "${manifest.name}"`);
          }}
          onRemovePlugin={(id) => {
            setPlugins((prev) => {
              const copy = { ...prev };
              delete copy[id];
              return copy;
            });
            notify("Removed custom plugin");
          }}
        />
      )}

      {showArchitectureModal && (
        <ArchitectureModal onClose={() => setShowArchitectureModal(false)} />
      )}

      {toastMsg && (
        <div className="fixed bottom-4 right-4 z-50 bg-[#1B202A] border border-[#323A4A] text-slate-100 text-xs px-3.5 py-2 rounded shadow-xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
