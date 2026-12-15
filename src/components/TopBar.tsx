import React, { useRef } from "react";
import {
  BookOpen,
  Download,
  FolderOpen,
  ImagePlus,
  Puzzle,
  Save,
} from "lucide-react";
import { SAMPLE_ARTWORKS } from "../data/defaultProject";

interface TopBarProps {
  projectName: string;
  onSelectSample: (sampleId: string) => void;
  onUploadImage: (file: File) => void;
  onImportProject: (file: File) => void;
  onSaveProject: () => void;
  onOpenPlugins: () => void;
  onOpenArchitecture: () => void;
  onExportSvg: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onSelectSample,
  onUploadImage,
  onImportProject,
  onSaveProject,
  onOpenPlugins,
  onOpenArchitecture,
  onExportSvg,
}) => {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);

  return (
    <header className="h-12 shrink-0 border-b border-[#252A34] bg-[#13161C] px-4 flex items-center justify-between gap-8">
      {/* Zone 1: Single-line brand wordmark */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          VectorForge
        </span>
        <span className="text-slate-600 select-none" aria-hidden="true">
          /
        </span>
        <span className="text-xs text-slate-400 truncate max-w-[200px]">
          {projectName}
        </span>
      </div>

      {/* Zone 2: Clean single-line studio actions */}
      <nav className="flex items-center gap-5 text-xs font-medium text-slate-300 overflow-x-auto">
        <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
          <label htmlFor="sample-select" className="text-slate-500">
            Sample:
          </label>
          <select
            id="sample-select"
            onChange={(e) => {
              if (e.target.value) onSelectSample(e.target.value);
            }}
            defaultValue="knight-castle"
            className="bg-[#1B2029] border border-[#2C3340] rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          >
            {SAMPLE_ARTWORKS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ImagePlus className="w-3.5 h-3.5 text-slate-400" />
          <span>Import Image</span>
        </button>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadImage(file);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={() => projectInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-slate-400" />
          <span>Open .vforge</span>
        </button>
        <input
          ref={projectInputRef}
          type="file"
          accept=".vforge,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportProject(file);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={onSaveProject}
          className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5 text-slate-400" />
          <span>Save .vforge</span>
        </button>

        <button
          type="button"
          onClick={onOpenPlugins}
          className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Puzzle className="w-3.5 h-3.5 text-slate-400" />
          <span>Plugins</span>
        </button>

        <button
          type="button"
          onClick={onOpenArchitecture}
          className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5 text-slate-400" />
          <span>Architecture</span>
        </button>
      </nav>

      {/* Zone 3: 1 primary CTA */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onExportSvg}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export SVG</span>
        </button>
      </div>
    </header>
  );
};
