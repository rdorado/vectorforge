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
import type { ImageNode, VectorNode } from "../types/vectorforge";

export type CompositionScope = "single" | "subtree" | "composite";

interface ProjectExplorerProps {
  rootImageNodeId: string;
  rootVectorNodeId: string;
  imageNodes: Record<string, ImageNode>;
  vectorNodes: Record<string, VectorNode>;
  selectedImageNodeId: string;
  scope: CompositionScope;
  onChangeScope: (scope: CompositionScope) => void;
  onSelectImageNode: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onCreateChildRegion: (parentId: string) => void;
  onMergeChildIntoParent: (childId: string) => void;
  onDeleteNode: (id: string) => void;
  onRenameNode: (id: string, nextName: string) => void;
  onToggleVectorLink: (vectorNodeId: string) => void;
}

export const ProjectExplorer: React.FC<ProjectExplorerProps> = ({
  rootImageNodeId,
  rootVectorNodeId,
  imageNodes,
  vectorNodes,
  selectedImageNodeId,
  scope,
  onChangeScope,
  onSelectImageNode,
  onToggleExpand,
  onToggleVisibility,
  onCreateChildRegion,
  onMergeChildIntoParent,
  onDeleteNode,
  onRenameNode,
  onToggleVectorLink,
}) => {
  const [activeTab, setActiveTab] = useState<"image" | "vector">("image");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  const renderImageBranch = (nodeId: string, depth: number) => {
    const node = imageNodes[nodeId];
    if (!node) return null;
    const hasChildren = node.childrenIds.length > 0;
    const isSelected = node.id === selectedImageNodeId;
    const vecNode = vectorNodes[node.vectorNodeId];
    const pathCount = vecNode?.document.paths.length ?? 0;

    return (
      <div key={node.id}>
        <div
          onClick={() => onSelectImageNode(node.id)}
          className={`group flex items-center gap-1.5 px-2 py-1.5 text-xs cursor-pointer transition-colors border-b border-transparent ${
            isSelected
              ? "bg-blue-600/15 text-blue-100"
              : "text-slate-300 hover:bg-[#1B2029]"
          }`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) onToggleExpand(node.id);
            }}
            className="w-4 h-4 flex items-center justify-center text-slate-500 hover:text-slate-200 shrink-0"
            aria-label={node.expanded ? "Collapse" : "Expand"}
          >
            {hasChildren ? (
              node.expanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )
            ) : (
              <span className="w-1.5 h-1.5 rounded-full bg-slate-700" />
            )}
          </button>

          {editingId === node.id ? (
            <input
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={() => {
                if (draftName.trim()) onRenameNode(node.id, draftName.trim());
                setEditingId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (draftName.trim()) onRenameNode(node.id, draftName.trim());
                  setEditingId(null);
                } else if (e.key === "Escape") {
                  setEditingId(null);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="flex-1 min-w-0 bg-[#0F1115] border border-blue-500 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                setEditingId(node.id);
                setDraftName(node.name);
              }}
              className="flex-1 min-w-0 truncate font-medium"
              title="Double-click to rename"
            >
              {node.name}
            </span>
          )}

          <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
            {pathCount}p
          </span>

          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
            <button
              type="button"
              title="Subdivide into child region"
              onClick={(e) => {
                e.stopPropagation();
                onCreateChildRegion(node.id);
              }}
              className="p-1 text-slate-400 hover:text-blue-400"
            >
              <Plus className="w-3 h-3" />
            </button>
            {node.parentId && (
              <button
                type="button"
                title="Merge back into parent"
                onClick={(e) => {
                  e.stopPropagation();
                  onMergeChildIntoParent(node.id);
                }}
                className="p-1 text-slate-400 hover:text-emerald-400"
              >
                <Combine className="w-3 h-3" />
              </button>
            )}
            {node.parentId && (
              <button
                type="button"
                title="Delete region"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteNode(node.id);
                }}
                className="p-1 text-slate-400 hover:text-red-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            title={node.visible ? "Hide region" : "Show region"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisibility(node.id);
            }}
            className="p-1 text-slate-500 hover:text-slate-200 shrink-0"
          >
            {node.visible ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-slate-600" />
            )}
          </button>
        </div>

        {node.expanded &&
          node.childrenIds.map((childId) => renderImageBranch(childId, depth + 1))}
      </div>
    );
  };

  const renderVectorBranch = (vecId: string, depth: number) => {
    const vec = vectorNodes[vecId];
    if (!vec) return null;
    const isSelected = vec.imageNodeId === selectedImageNodeId;
    const parentImg = imageNodes[vec.imageNodeId];
    const hasChildren = vec.childrenIds.length > 0;

    return (
      <div key={vec.id}>
        <div
          onClick={() => onSelectImageNode(vec.imageNodeId)}
          className={`group flex items-center gap-1.5 px-2 py-1.5 text-xs cursor-pointer transition-colors ${
            isSelected
              ? "bg-emerald-500/15 text-emerald-100"
              : "text-slate-300 hover:bg-[#1B2029]"
          }`}
          style={{ paddingLeft: `${10 + depth * 14}px` }}
        >
          <Spline className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="flex-1 min-w-0 truncate font-medium">{vec.name}</span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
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
              onToggleVectorLink(vec.id);
            }}
            className={`p-1 shrink-0 ${
              vec.linkedToRaster
                ? "text-emerald-400 hover:text-emerald-300"
                : "text-amber-400 hover:text-amber-300"
            }`}
          >
            {vec.linkedToRaster ? (
              <Link2 className="w-3.5 h-3.5" />
            ) : (
              <Link2Off className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {hasChildren &&
          parentImg?.expanded !== false &&
          vec.childrenIds.map((cid) => renderVectorBranch(cid, depth + 1))}
      </div>
    );
  };

  return (
    <aside className="w-[272px] shrink-0 border-r border-[#252A34] bg-[#13161C] flex flex-col min-h-0">
      {/* Tree Mode Switcher */}
      <div className="p-2.5 border-b border-[#252A34] flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#0B0D11] rounded border border-[#222732]">
          <button
            type="button"
            onClick={() => setActiveTab("image")}
            className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "image"
                ? "bg-[#1E232E] text-slate-100"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <FolderTree className="w-3.5 h-3.5 text-blue-400" />
            <span>Image Tree</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("vector")}
            className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "vector"
                ? "bg-[#1E232E] text-slate-100"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Spline className="w-3.5 h-3.5 text-emerald-400" />
            <span>Vector Tree</span>
          </button>
        </div>

        {/* View Scope */}
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>View Scope</span>
          <div className="flex items-center gap-0.5 bg-[#0B0D11] p-0.5 rounded border border-[#222732]">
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
                onClick={() => onChangeScope(s.id)}
                className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer ${
                  scope === s.id
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tree Content */}
      <div className="flex-1 overflow-y-auto py-1.5">
        {activeTab === "image"
          ? renderImageBranch(rootImageNodeId, 0)
          : renderVectorBranch(rootVectorNodeId, 0)}
      </div>

      {/* Quick Action Bar */}
      <div className="p-2.5 border-t border-[#252A34] flex items-center gap-2">
        <button
          type="button"
          onClick={() => onCreateChildRegion(selectedImageNodeId)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded bg-[#1B2029] hover:bg-[#232936] border border-[#2B3240] text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Scissors className="w-3.5 h-3.5 text-blue-400" />
          <span>Add Child Region</span>
        </button>
      </div>
    </aside>
  );
};
