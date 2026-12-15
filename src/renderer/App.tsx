import React, { useEffect } from "react";
import { TopBar } from "@features/project/components/TopBar/TopBar";
import { ProjectExplorer } from "@features/project/components/ProjectExplorer/ProjectExplorer";
import { StudioCanvas } from "@features/canvas/components/StudioCanvas/StudioCanvas";
import { PropertiesPanel } from "@features/ai/components/PropertiesPanel/PropertiesPanel";
import { NodeGraphWorkspace } from "@features/graph/components/NodeGraphWorkspace/NodeGraphWorkspace";
import { PluginManagerModal } from "@features/plugins/components/PluginManagerModal/PluginManagerModal";
import { ArchitectureModal } from "@features/architecture/components/ArchitectureModal/ArchitectureModal";
import { AboutModal } from "@features/project/components/AboutModal/AboutModal";
import { useProjectStore } from "@stores/useProjectStore";
import { useWorkspaceStore } from "@stores/useWorkspaceStore";
import styles from "./App.module.css";

export default function App() {
  const project = useProjectStore((s) => s.project);
  const bootProject = useProjectStore((s) => s.bootProject);

  const selectedImageNodeId = useWorkspaceStore((s) => s.selectedImageNodeId);
  const selectedGraphNodeId = useWorkspaceStore((s) => s.selectedGraphNodeId);
  const setSelectedGraphNodeId = useWorkspaceStore((s) => s.setSelectedGraphNodeId);
  const showPluginsModal = useWorkspaceStore((s) => s.showPluginsModal);
  const showArchitectureModal = useWorkspaceStore((s) => s.showArchitectureModal);
  const showAboutModal = useWorkspaceStore((s) => s.showAboutModal);
  const toastMsg = useWorkspaceStore((s) => s.toastMsg);

  useEffect(() => {
    void bootProject();
  }, [bootProject]);

  useEffect(() => {
    if (!project) return;
    const imgNode = project.imageNodes[selectedImageNodeId];
    if (!imgNode) return;
    const exists = imgNode.graph.nodes.some((n) => n.id === selectedGraphNodeId);
    if (!exists) {
      const traceNode = imgNode.graph.nodes.find((n) => n.pluginId === "vector.trace_svg");
      setSelectedGraphNodeId(traceNode?.id || imgNode.graph.nodes[0]?.id || null);
    }
  }, [selectedImageNodeId, project, selectedGraphNodeId, setSelectedGraphNodeId]);

  if (!project) {
    return <div className={styles.loading}>Initializing VectorForge Workspace…</div>;
  }

  return (
    <div className={styles.shell}>
      <TopBar />
      <main className={styles.mainGrid}>
        <ProjectExplorer />
        <StudioCanvas />
        <PropertiesPanel />
      </main>
      <NodeGraphWorkspace />

      {showPluginsModal && <PluginManagerModal />}
      {showArchitectureModal && <ArchitectureModal />}
      {showAboutModal && <AboutModal />}
      {toastMsg && <div className={styles.toast}>{toastMsg}</div>}
    </div>
  );
}
