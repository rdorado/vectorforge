import React, { useState } from "react";
import { Download, Search, X } from "lucide-react";
import { ARCHITECTURE_DELIVERABLES } from "@features/architecture/data/architectureDocs";
import { useWorkspaceStore } from "@stores/useWorkspaceStore";
import { Button } from "@shared/components/Button/Button";
import styles from "./ArchitectureModal.module.css";

export const ArchitectureModal: React.FC = () => {
  const [selectedNum, setSelectedNum] = useState(1);
  const [query, setQuery] = useState("");
  const setShowArchitectureModal = useWorkspaceStore((s) => s.setShowArchitectureModal);

  const filtered = ARCHITECTURE_DELIVERABLES.filter(
    (d) =>
      d.title.toLowerCase().includes(query.toLowerCase()) ||
      d.summary.toLowerCase().includes(query.toLowerCase()) ||
      d.markdown.toLowerCase().includes(query.toLowerCase())
  );

  const activeDoc =
    ARCHITECTURE_DELIVERABLES.find((d) => d.number === selectedNum) ||
    ARCHITECTURE_DELIVERABLES[0];

  const handleDownloadMarkdown = () => {
    const fullMd = [
      "# VectorForge — Complete System Architecture & Engineering Specification",
      "",
      ...ARCHITECTURE_DELIVERABLES.map(
        (d) => `## ${d.number}. ${d.title}\n*Category: ${d.category}*\n\n${d.markdown}\n`
      ),
    ].join("\n");

    const blob = new Blob([fullMd], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "VectorForge_Architecture_Deliverables_1_to_23.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.backdrop}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <div>
            <h2 className={styles.title}>
              VectorForge Engineering Specification (Deliverables 01–23)
            </h2>
            <p className={styles.subtitle}>
              PRD, Domain Model, Electron Architecture, CSS Modules, Zustand State, Plugin SDK &
              Roadmaps
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button variant="primary" size="md" onClick={handleDownloadMarkdown}>
              <Download size={14} />
              <span>Export Full Spec (.md)</span>
            </Button>
            <button
              type="button"
              onClick={() => setShowArchitectureModal(false)}
              className={styles.closeBtn}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className={styles.splitBody}>
          <div className={styles.sidebar}>
            <div className={styles.searchWrap}>
              <div className={styles.searchBox}>
                <Search size={13} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search 23 deliverables…"
                  className={styles.searchInput}
                />
              </div>
            </div>
            <div className={styles.tocList}>
              {filtered.map((d) => (
                <button
                  key={d.number}
                  type="button"
                  onClick={() => setSelectedNum(d.number)}
                  className={`${styles.tocItem} ${d.number === activeDoc.number ? styles.tocItemActive : ""}`}
                >
                  <div className={styles.tocTitle}>
                    {String(d.number).padStart(2, "0")}. {d.title}
                  </div>
                  <div className={styles.tocCategory}>{d.category}</div>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.reader}>
            <div className={styles.docHeader}>
              <div className={styles.docKicker}>
                {String(activeDoc.number).padStart(2, "0")} · {activeDoc.category}
              </div>
              <h3 className={styles.docTitle}>{activeDoc.title}</h3>
              <p className={styles.docSummary}>{activeDoc.summary}</p>
            </div>
            <div className={styles.docContent}>{activeDoc.markdown}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
