import React, { useState } from "react";
import { Download, Search, X } from "lucide-react";
import { ARCHITECTURE_DELIVERABLES } from "../data/architectureDocs";

interface ArchitectureModalProps {
  onClose: () => void;
}

export const ArchitectureModal: React.FC<ArchitectureModalProps> = ({ onClose }) => {
  const [selectedNum, setSelectedNum] = useState(1);
  const [query, setQuery] = useState("");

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
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6">
      <div className="w-full max-w-5xl h-[86vh] bg-[#13161C] border border-[#2A303D] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#252A34] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              VectorForge Engineering Specification (Deliverables 01–23)
            </h2>
            <p className="text-xs text-slate-400">
              Complete PRD, Domain Model, Plugin SDK, Dual-Tree Architecture, .vforge Format, SQLite Schema & Roadmaps
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Full Spec (.md)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded hover:bg-[#1E232E] text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Split */}
        <div className="flex-1 min-h-0 flex">
          {/* TOC Sidebar */}
          <div className="w-72 border-r border-[#252A34] bg-[#0F1115] flex flex-col min-h-0">
            <div className="p-2.5 border-b border-[#222732]">
              <div className="flex items-center gap-2 bg-[#161A22] border border-[#2A303D] rounded px-2.5 py-1.5">
                <Search className="w-3.5 h-3.5 text-slate-500" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search 23 deliverables…"
                  className="flex-1 bg-transparent text-xs text-slate-200 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto py-1">
              {filtered.map((d) => (
                <button
                  key={d.number}
                  type="button"
                  onClick={() => setSelectedNum(d.number)}
                  className={`w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer border-b border-[#191D26] ${
                    d.number === activeDoc.number
                      ? "bg-blue-600/15 text-blue-200"
                      : "text-slate-400 hover:bg-[#171B23] hover:text-slate-200"
                  }`}
                >
                  <div className="font-medium truncate">
                    {String(d.number).padStart(2, "0")}. {d.title}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">{d.category}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Document Reader */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="pb-3 border-b border-[#252A34]">
              <div className="text-xs text-blue-400 font-medium">
                {String(activeDoc.number).padStart(2, "0")} · {activeDoc.category}
              </div>
              <h3 className="font-display text-xl font-bold text-slate-100 mt-1">
                {activeDoc.title}
              </h3>
              <p className="text-sm text-slate-400 mt-1">{activeDoc.summary}</p>
            </div>

            <div className="space-y-3 text-sm text-slate-300 leading-relaxed whitespace-pre-wrap font-sans">
              {activeDoc.markdown}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
