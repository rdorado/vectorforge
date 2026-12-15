import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useWorkspaceStore } from "@stores/useWorkspaceStore";
import { platformBridge } from "@shared/lib/platformBridge";
import { Button } from "@shared/components/Button/Button";
import styles from "./AboutModal.module.css";

interface AppRuntimeInfo {
  runtime: "Electron Desktop" | "Web Preview";
  version: string;
  platform: string;
  pluginsDir: string;
}

export const AboutModal: React.FC = () => {
  const setShowAboutModal = useWorkspaceStore((s) => s.setShowAboutModal);
  const [info, setInfo] = useState<AppRuntimeInfo>({
    runtime: "Web Preview",
    version: "1.0.0",
    platform: typeof navigator !== "undefined" ? navigator.platform : "unknown",
    pluginsDir: "~/.vectorforge/plugins",
  });

  useEffect(() => {
    let active = true;
    void platformBridge.getAppInfo().then((res) => {
      if (active) setInfo(res);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowAboutModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setShowAboutModal]);

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) setShowAboutModal(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="vf-about-title"
    >
      <div className={styles.modal}>
        <div className={styles.header}>
          <div>
            <div className={styles.brandRow}>
              <h2 id="vf-about-title" className={styles.title}>
                VectorForge
              </h2>
              <span className={styles.badge}>v{info.version}</span>
            </div>
            <p className={styles.subtitle}>Hierarchical Raster-to-Vector Desktop Studio</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAboutModal(false)}
            className={styles.closeBtn}
            aria-label="Close About dialog"
          >
            <X size={16} />
          </button>
        </div>

        <div className={styles.body}>
          <p className={styles.description}>
            VectorForge transforms raster artwork into editable vector graphics through an
            arbitrary-depth Image Tree, synchronized Vector Tree, non-destructive node processing
            graphs, extensible Python/JS plugins, and Gemini AI-assisted workflows.
          </p>

          <div className={styles.infoGrid}>
            <span className={styles.infoLabel}>Runtime</span>
            <span className={styles.infoValue}>{info.runtime}</span>

            <span className={styles.infoLabel}>Platform</span>
            <span className={styles.infoValue}>{info.platform}</span>

            <span className={styles.infoLabel}>Plugins Folder</span>
            <span className={styles.infoValue}>{info.pluginsDir}</span>
          </div>

          <ul className={styles.featureList}>
            <li>Recursive spatial region subdivision &amp; parent merging</li>
            <li>Interactive cubic Bézier anchor &amp; tangent handle editing</li>
            <li>ComfyUI-style typed DAG per region with live bypass &amp; JS/Python plugins</li>
            <li>Fabrication SVG export presets for Web, CNC, Laser Cutting &amp; Embroidery</li>
          </ul>
        </div>

        <div className={styles.footer}>
          <Button variant="primary" size="md" onClick={() => setShowAboutModal(false)}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
