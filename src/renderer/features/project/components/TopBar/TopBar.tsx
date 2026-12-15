import React, { useRef } from "react";
import {
  BookOpen,
  Download,
  FolderOpen,
  ImagePlus,
  Moon,
  Puzzle,
  Save,
  Sun,
} from "lucide-react";
import { SAMPLE_ARTWORKS } from "@renderer/data/defaultProject";
import { useProjectStore } from "@stores/useProjectStore";
import { useWorkspaceStore } from "@stores/useWorkspaceStore";
import { platformBridge } from "@shared/lib/platformBridge";
import { serializeVectorDocumentToSvg } from "@features/vector/engine/svgSerializer";
import { Button } from "@shared/components/Button/Button";
import styles from "./TopBar.module.css";

export const TopBar: React.FC = () => {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);

  const project = useProjectStore((s) => s.project);
  const selectSample = useProjectStore((s) => s.selectSample);
  const importImageFromDataUrl = useProjectStore((s) => s.importImageFromDataUrl);
  const importProjectJson = useProjectStore((s) => s.importProjectJson);

  const theme = useWorkspaceStore((s) => s.theme);
  const toggleTheme = useWorkspaceStore((s) => s.toggleTheme);
  const selectedImageNodeId = useWorkspaceStore((s) => s.selectedImageNodeId);
  const setShowPluginsModal = useWorkspaceStore((s) => s.setShowPluginsModal);
  const setShowArchitectureModal = useWorkspaceStore((s) => s.setShowArchitectureModal);
  const notify = useWorkspaceStore((s) => s.notify);

  if (!project) return null;

  const handleImportImageClick = async () => {
    const nativeRes = await platformBridge.importImageFromNativeDialog();
    if (nativeRes) {
      await importImageFromDataUrl(nativeRes.fileName.replace(/\.[^.]+$/, ""), nativeRes.dataUrl);
      return;
    }
    imageInputRef.current?.click();
  };

  const handleOpenProjectClick = async () => {
    const nativeRes = await platformBridge.openProjectFromNativeDialog();
    if (nativeRes) {
      try {
        await importProjectJson(nativeRes.content);
      } catch {
        notify("Invalid .vforge file");
      }
      return;
    }
    projectInputRef.current?.click();
  };

  const handleSaveProject = async () => {
    const fileName = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.vforge`;
    const msg = await platformBridge.saveProject(fileName, JSON.stringify(project, null, 2));
    notify(msg);
  };

  const handleExportSvg = async () => {
    const imgNode = project.imageNodes[selectedImageNodeId] || project.imageNodes[project.rootImageNodeId];
    const vecNode = project.vectorNodes[imgNode.vectorNodeId];
    const svg = serializeVectorDocumentToSvg(
      vecNode.document,
      project.exportSettings.strokeOnly,
      project.name
    );
    const fileName = `${imgNode.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.svg`;
    const msg = await platformBridge.saveSvg(fileName, svg);
    notify(`${msg} (${project.exportSettings.profile})`);
  };

  return (
    <header className={styles.header}>
      <div className={styles.brandZone}>
        <span className={styles.wordmark}>VectorForge</span>
        <span className={styles.sep} aria-hidden="true">/</span>
        <span className={styles.projectTitle}>{project.name}</span>
      </div>

      <nav className={styles.navZone}>
        <div className={styles.sampleGroup}>
          <label htmlFor="vf-sample-select" className={styles.sampleLabel}>
            Sample:
          </label>
          <select
            id="vf-sample-select"
            defaultValue="knight-castle"
            onChange={(e) => {
              if (e.target.value) void selectSample(e.target.value);
            }}
            className={styles.select}
          >
            {SAMPLE_ARTWORKS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <button type="button" onClick={() => void handleImportImageClick()} className={styles.navBtn}>
          <ImagePlus className={styles.navIcon} />
          <span>Import Image</span>
        </button>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className={styles.hiddenInput}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              void importImageFromDataUrl(file.name.replace(/\.[^.]+$/, ""), String(reader.result || ""));
            };
            reader.readAsDataURL(file);
            e.target.value = "";
          }}
        />

        <button type="button" onClick={() => void handleOpenProjectClick()} className={styles.navBtn}>
          <FolderOpen className={styles.navIcon} />
          <span>Open .vforge</span>
        </button>
        <input
          ref={projectInputRef}
          type="file"
          accept=".vforge,.json"
          className={styles.hiddenInput}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              void importProjectJson(String(reader.result || "")).catch(() =>
                notify("Failed to parse .vforge file")
              );
            };
            reader.readAsText(file);
            e.target.value = "";
          }}
        />

        <button type="button" onClick={() => void handleSaveProject()} className={styles.navBtn}>
          <Save className={styles.navIcon} />
          <span>Save .vforge</span>
        </button>

        <button type="button" onClick={() => setShowPluginsModal(true)} className={styles.navBtn}>
          <Puzzle className={styles.navIcon} />
          <span>Plugins</span>
        </button>

        <button type="button" onClick={() => setShowArchitectureModal(true)} className={styles.navBtn}>
          <BookOpen className={styles.navIcon} />
          <span>Architecture</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className={styles.navBtn}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
        >
          {theme === "dark" ? <Sun className={styles.navIcon} /> : <Moon className={styles.navIcon} />}
          <span>{theme === "dark" ? "Light" : "Dark"}</span>
        </button>
      </nav>

      <div className={styles.actionZone}>
        <Button variant="primary" size="md" onClick={() => void handleExportSvg()}>
          <Download size={14} />
          <span>Export SVG</span>
        </Button>
      </div>
    </header>
  );
};
