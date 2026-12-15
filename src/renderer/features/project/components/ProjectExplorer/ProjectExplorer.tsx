import React, { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Combine,
  Eye,
  EyeOff,
  FolderTree,
  Link2,
  Link2Off,
  Plus,
  Scissors,
  Spline,
  Trash2,
} from "lucide-react";
import { useProjectStore } from "@stores/useProjectStore";
import { useWorkspaceStore } from "@stores/useWorkspaceStore";
import { Button } from "@shared/components/Button/Button";
import styles from "./ProjectExplorer.module.css";

export const ProjectExplorer: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"image" | "vector">("image");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  const project = useProjectStore((s) => s.project);
  const toggleNodeExpand = useProjectStore((s) => s.toggleNodeExpand);
  const toggleNodeVisibility = useProjectStore((s) => s.toggleNodeVisibility);
  const quickSubdivideNode = useProjectStore((s) => s.quickSubdivideNode);
  const mergeChildIntoParent = useProjectStore((s) => s.mergeChildIntoParent);
  const deleteImageNode = useProjectStore((s) => s.deleteImageNode);
  const renameImageNode = useProjectStore((s) => s.renameImageNode);
  const toggleVectorLink = useProjectStore((s) => s.toggleVectorLink);

  const selectedImageNodeId = useWorkspaceStore((s) => s.selectedImageNodeId);
  const setSelectedImageNodeId = useWorkspaceStore((s) => s.setSelectedImageNodeId);
  const scope = useWorkspaceStore((s) => s.scope);
  const setScope = useWorkspaceStore((s) => s.setScope);

  if (!project) return null;

  const { rootImageNodeId, rootVectorNodeId, imageNodes, vectorNodes } = project;

  const renderImageBranch = (nodeId: string, depth: number) => {
    const node = imageNodes[nodeId];
    if (!node) return null;
    const hasChildren = node.childrenIds.length > 0;
    const isSelected = node.id === selectedImageNodeId;
    const pathCount = vectorNodes[node.vectorNodeId]?.document.paths.length ?? 0;

    return (
      <div key={node.id}>
        <div
          onClick={() => setSelectedImageNodeId(node.id)}
          className={`${styles.row} ${isSelected ? styles.rowSelected : ""}`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) toggleNodeExpand(node.id);
            }}
            className={styles.expandBtn}
            aria-label={node.expanded ? "Collapse" : "Expand"}
          >
            {hasChildren ? (
              node.expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />
            ) : (
              <span className={styles.leafDot} />
            )}
          </button>

          {editingId === node.id ? (
            <input
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={() => {
                if (draftName.trim()) renameImageNode(node.id, draftName.trim());
                setEditingId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (draftName.trim()) renameImageNode(node.id, draftName.trim());
                  setEditingId(null);
                } else if (e.key === "Escape") {
                  setEditingId(null);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className={styles.renameInput}
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                setEditingId(node.id);
                setDraftName(node.name);
              }}
              className={styles.rowName}
              title="Double-click to rename"
            >
              {node.name}
            </span>
          )}

          <span className={styles.metric}>{pathCount}p</span>

          <div className={styles.rowActions}>
            <button
              type="button"
              title="Subdivide into child region"
              onClick={(e) => {
                e.stopPropagation();
                void quickSubdivideNode(node.id);
              }}
              className={styles.iconBtn}
            >
              <Plus size={12} />
            </button>
            {node.parentId && (
              <button
                type="button"
                title="Merge back into parent"
                onClick={(e) => {
                  e.stopPropagation();
                  mergeChildIntoParent(node.id);
                }}
                className={styles.iconBtn}
              >
                <Combine size={12} />
              </button>
            )}
            {node.parentId && (
              <button
                type="button"
                title="Delete region"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteImageNode(node.id);
                }}
                className={`${styles.iconBtn} ${styles.iconDanger}`}
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>

          <button
            type="button"
            title={node.visible ? "Hide region" : "Show region"}
            onClick={(e) => {
              e.stopPropagation();
              toggleNodeVisibility(node.id);
            }}
            className={styles.iconBtn}
          >
            {node.visible ? <Eye size={13} /> : <EyeOff size={13} />}
          </button>
        </div>

        {node.expanded && node.childrenIds.map((cid) => renderImageBranch(cid, depth + 1))}
      </div>
    );
  };

  const renderVectorBranch = (vecId: string, depth: number) => {
    const vec = vectorNodes[vecId];
    if (!vec) return null;
    const isSelected = vec.imageNodeId === selectedImageNodeId;
    const parentImg = imageNodes[vec.imageNodeId];

    return (
      <div key={vec.id}>
        <div
          onClick={() => setSelectedImageNodeId(vec.imageNodeId)}
          className={`${styles.row} ${isSelected ? styles.rowSelectedVector : ""}`}
          style={{ paddingLeft: `${10 + depth * 14}px` }}
        >
          <Spline size={13} className={styles.iconLinked} />
          <span className={styles.rowName}>{vec.name}</span>
          <span className={styles.metric}>
            {vec.document.paths.length}·{vec.document.totalAnchors}
          </span>
          <button
            type="button"
            title={
              vec.linkedToRaster
                ? "Linked to Raster Processing Graph (click to lock manual edits)"
                : "Manual Vector Lock (click to re-link to Raster Graph)"
            }
            onClick={(e) => {
              e.stopPropagation();
              toggleVectorLink(vec.id);
            }}
            className={`${styles.iconBtn} ${vec.linkedToRaster ? styles.iconLinked : styles.iconLocked}`}
          >
            {vec.linkedToRaster ? <Link2 size={13} /> : <Link2Off size={13} />}
          </button>
        </div>

        {vec.childrenIds.length > 0 &&
          parentImg?.expanded !== false &&
          vec.childrenIds.map((cid) => renderVectorBranch(cid, depth + 1))}
      </div>
    );
  };

  return (
    <aside className={styles.sidebar}>
      <div className={styles.header}>
        <div className={styles.tabs}>
          <button
            type="button"
            onClick={() => setActiveTab("image")}
            className={`${styles.tabBtn} ${activeTab === "image" ? styles.tabBtnActive : ""}`}
          >
            <FolderTree size={13} />
            <span>Image Tree</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("vector")}
            className={`${styles.tabBtn} ${activeTab === "vector" ? styles.tabBtnActive : ""}`}
          >
            <Spline size={13} />
            <span>Vector Tree</span>
          </button>
        </div>

        <div className={styles.scopeRow}>
          <span>View Scope</span>
          <div className={styles.scopeGroup}>
            {(
              [
                { id: "single", label: "Region" },
                { id: "subtree", label: "Subtree" },
                { id: "composite", label: "All" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setScope(s.id)}
                className={`${styles.scopeBtn} ${scope === s.id ? styles.scopeBtnActive : ""}`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.treeBody}>
        {activeTab === "image"
          ? renderImageBranch(rootImageNodeId, 0)
          : renderVectorBranch(rootVectorNodeId, 0)}
      </div>

      <div className={styles.footer}>
        <Button fullWidth onClick={() => void quickSubdivideNode(selectedImageNodeId)}>
          <Scissors size={13} />
          <span>Add Child Region</span>
        </Button>
      </div>
    </aside>
  );
};
