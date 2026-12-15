export interface ArchitectureSection {
  number: number;
  title: string;
  category: "Product & Domain" | "Core Platform" | "Data & Interfaces" | "Roadmap & Security";
  summary: string;
  markdown: string;
}

export const ARCHITECTURE_DELIVERABLES: ArchitectureSection[] = [
  {
    number: 1,
    title: "Product Requirements Document (PRD)",
    category: "Product & Domain",
    summary: "Vision, target personas, functional requirements, and non-destructive workflow KPIs.",
    markdown: `### 1.1 Product Vision
VectorForge is a non-destructive desktop studio that bridges raster imagery, hierarchical spatial decomposition, procedural node graphs, and precision Bezier vector editing. Unlike single-pass raster-to-SVG converters, VectorForge decomposes complex artwork into an arbitrary-depth **Image Tree** where every sub-region carries an independent **Processing Graph** and a live-linked **Vector Tree** node.

### 1.2 Target Personas
- **Illustrators & Printmakers**: Decomposing scanned ink/gouache illustrations into layered, editable SVG paths without losing tonal nuance.
- **Fabrication Engineers (CNC / Laser / Embroidery)**: Preparing clean single-line centreline toolpaths, kerf-offset outlines, and closed contours per region.
- **Technical Designers & Game Artists**: Converting concept art, blueprints, and UI emblems into lightweight, semantic vector assets.

### 1.3 Core Functional Requirements
1. **Infinite Recursive Image Decomposition**: Crop, AI-detect, or mask-extract child regions indefinitely; merge child outputs back into parents.
2. **Synchronized Dual Trees**: Every Image Tree node maps 1:1 to a linked Vector Tree node with selective propagation.
3. **Node-Based Processing Graph**: ComfyUI-style typed DAG per region with non-destructive bypass, duplicate, and live preview.
4. **First-Class Plugin Architecture**: Dynamic plugin discovery across Python, JavaScript, and WebAssembly runtimes without core recompilation.
5. **Multi-Mode Viewport**: Switch instantaneously between Raster, Vector, Overlay, and Composite views with interactive Bezier node editing.
6. **Gemini AI Assistance**: Semantic region detection, auto-naming, target-specific SVG cleanup, and prompt-driven graph reconfiguration.`,
  },
  {
    number: 2,
    title: "Domain Model",
    category: "Product & Domain",
    summary: "Aggregate roots, value objects, and typed data-flow primitives.",
    markdown: `### 2.1 Core Aggregates
- **VForgeProject (Root Aggregate)**: Owns root image dimensions, \`ImageNode\` tree map, \`VectorNode\` tree map, \`PluginReference[]\`, and \`ExportSettings\`.
- **ImageNode**: Represents a cropped spatial region (\`NormalizedRect\`) referencing its parent and ordered children, source raster buffer, local \`ProcessingGraph\`, \`OperationHistoryEntry[]\`, and \`vectorNodeId\`.
- **VectorNode**: Linked vector counterpart storing \`VectorDocumentData\` (Bezier paths, winding, fill/stroke, anchor count, complexity metrics).
- **ProcessingGraph**: Directed Acyclic Graph (\`GraphNode[]\`, \`GraphEdge[]\`) evaluated topologically.
- **PluginManifest**: Self-describing SDK descriptor defining typed input/output sockets, UI parameter schemas, runtime adapter, and semantic version constraints.

### 2.2 Typed Socket System
All edges enforce strict port compatibility across 10 canonical types:
\`RasterImage\`, \`VectorDocument\`, \`VectorPath\`, \`SelectionMask\`, \`ProjectNode\`, \`Metadata\`, \`Text\`, \`Prompt\`, \`AIResult\`, \`File\`.`,
  },
  {
    number: 3,
    title: "High-Level Architecture & Tech Stack Justification",
    category: "Product & Domain",
    summary: "Electron Main/Preload/Renderer desktop architecture with Web Workers & Python compute host.",
    markdown: `### 3.1 Desktop Architecture (Electron)
- **Main Process (\`electron/main/\`)**: Native BrowserWindow management, OS file dialogs (\`.vforge\`, SVG export), local plugin directory scanner (\`~/.vectorforge/plugins/\`), isolated Python subprocess runner, and Gemini AI gateway keeping \`GEMINI_API_KEY\` strictly off the renderer.
- **Preload Bridge (\`electron/preload/index.ts\`)**: Exposes a minimal typed \`window.vectorforge\` contract via \`contextBridge\` with \`contextIsolation: true\`, \`nodeIntegration: false\`, and \`sandbox: true\`.
- **Renderer Studio (\`src/renderer/\`)**: React 19 + TypeScript + Zustand stores + CSS Modules with Light/Dark theme tokens, Web Worker off-main-thread raster processing, and dual web-preview compatibility via \`platformBridge.ts\`.
- **Compute Sidecar (Python / Native)**: Executed on demand via \`electron/main/pluginHost.ts\` for OpenCV, Potrace, and Shapely fabrication pipelines.`,
  },
  {
    number: 4,
    title: "Plugin Architecture",
    category: "Core Platform",
    summary: "Multi-runtime plugin host (Python, JavaScript, WebAssembly) with zero-recompile hot loading.",
    markdown: `### 4.1 Core Platform Philosophy
Plugins are treated as primary architectural citizens—all built-in raster filters, vectorisers, selection tools, and AI actions implement the exact same \`PluginManifest\` contract as third-party add-ons.

### 4.2 Execution Runtimes
1. **JavaScript Sandbox**: Isolated execution context with \`ImageData\` buffers for cross-platform pixel filters.
2. **Python Host (\`electron/main/pluginHost.ts\`)**: Executes verified \`plugin.vforge.json\` entrypoints via isolated \`python3\` child processes with path-traversal guards and timeouts.
3. **WebAssembly (WASI)**: Deterministic compute target for contour tracing and Boolean geometry.`,
  },
  {
    number: 5,
    title: "Plugin SDK Design",
    category: "Core Platform",
    summary: "Declarative manifest schema, typed ports, auto-generated UI controls, and lifecycle hooks.",
    markdown: `### 5.1 Manifest Contract (\`plugin.vforge.json\`)
\`\`\`json
{
  "id": "acme.bilateral_ink",
  "name": "Bilateral Ink Cleaner",
  "author": "Acme Studio",
  "category": "Raster",
  "version": "1.3.0",
  "sdkVersion": "1.2.0",
  "runtime": "python-spec",
  "entrypoint": "node.py",
  "inputs": [{ "id": "image", "name": "RasterImage", "dataType": "RasterImage" }],
  "outputs": [{ "id": "image", "name": "RasterImage", "dataType": "RasterImage" }],
  "parameters": [
    { "key": "sigma", "label": "Spatial Sigma", "type": "slider", "min": 1, "max": 25, "defaultValue": 9 }
  ]
}
\`\`\`
### 5.2 Auto-Generated Inspector Controls
The Properties Panel dynamically renders sliders, numeric steppers, color pickers, booleans, and dropdowns directly from \`parameters[]\`, eliminating custom UI boilerplate for plugin authors.`,
  },
  {
    number: 6,
    title: "Plugin Discovery System",
    category: "Core Platform",
    summary: "Directory scanning, semantic version compatibility checks, and hot-reload registry.",
    markdown: `### 6.1 Discovery Pipeline
1. **Search Paths**: Scans \`~/.vectorforge/plugins/*/plugin.vforge.json\` via Electron IPC and bundled core manifests.
2. **Validation**: Validates JSON Schema against \`CORE_SDK_VERSION\` and checks runtime availability.
3. **Compatibility Matrix**: Enforces SemVer major-version lock (\`^1.x\`). Incompatible or missing-runtime plugins appear disabled in the Plugin Manager with actionable diagnostics rather than crashing startup.
4. **Hot Registration**: Store updates via \`usePluginStore\` immediately populate the Node Graph palette.`,
  },
  {
    number: 7,
    title: "Processing Graph Design",
    category: "Core Platform",
    summary: "Typed DAG execution, dirty-subtree invalidation, bypass mode, and intermediate inspection.",
    markdown: `### 7.1 Topological Execution & Caching
Each \`ImageNode\` owns an isolated \`ProcessingGraph\`. Execution computes Kahn's topological sort, detects cycles prior to edge commit, and caches node outputs cleanly. Editing a downstream \`Bezier Simplify\` slider avoids breaking upstream topology.

### 7.2 Non-Destructive Operations
Nodes support **Bypass/Disable** (transparently forwarding primary \`RasterImage\` or \`VectorDocument\` streams), **Duplicate**, **Disconnect**, and **Intermediate Buffer Inspection** directly on the central canvas.`,
  },
  {
    number: 8,
    title: "Image Tree Design",
    category: "Core Platform",
    summary: "Arbitrary-depth spatial region hierarchy, crop inheritance, and parent merge semantics.",
    markdown: `### 8.1 Spatial Hierarchy
The root node owns the canonical full-resolution raster asset. Child nodes store normalized root-relative bounding boxes (\`NormalizedRect\`) plus cropped raster data.

### 8.2 Operations
- **Subdivide (Crop / Magic Wand / AI Detect)**: Spawns a child \`ImageNode\` with an initialized default Processing Graph and linked \`VectorNode\`.
- **Isolate vs. Composite View**: Users inspect a single node, an entire subtree, or the full composed canvas.
- **Merge Into Parent**: Composites child vector/raster outputs back into the parent region and archives the merge operation in \`OperationHistoryEntry[]\`.`,
  },
  {
    number: 9,
    title: "Vector Tree Design",
    category: "Core Platform",
    summary: "Bidirectional raster-vector linking, Bezier editing, and propagation policies.",
    markdown: `### 9.1 Linked Representation
Every \`ImageNode\` owns a corresponding \`VectorNode\`. Whenever an ImageNode's Processing Graph emits a new \`VectorDocument\`, the linked \`VectorNode\` updates automatically while preserving user-locked manual Bezier overrides if \`linkedToRaster\` is toggled to manual lock.

### 9.2 Non-Destructive Vector Editing
Manual Bezier edits (anchor move, handle tangent drag, point delete) set \`linkedToRaster = false\` so upstream raster re-runs never silently overwrite hand-tuned curves without explicit re-linking.`,
  },
  {
    number: 10,
    title: "Project File Format (.vforge)",
    category: "Data & Interfaces",
    summary: "Self-contained project specification bundling source rasters, trees, graphs, and plugin pins.",
    markdown: `### 10.1 Container Layout
\`.vforge\` stores \`formatVersion\`, project dimensions, normalized \`imageNodes\`, \`vectorNodes\`, \`pluginRefs\`, and \`exportSettings\`. In Electron, files open and save natively through OS dialogs via \`electron/main/ipcHandlers.ts\`.`,
  },
  {
    number: 11,
    title: "State Store & Local Persistence",
    category: "Data & Interfaces",
    summary: "Normalized Zustand slices with decoupled high-frequency viewport state.",
    markdown: `### 11.1 Zustand Store Split
- **\`useProjectStore\`**: Canonical \`VForgeProject\` document, tree & graph mutations, and native/localStorage persistence.
- **\`useWorkspaceStore\`**: High-frequency ephemeral state (tool selection, view mode, theme mode, canvas pan/zoom, execution snapshots) decoupled so 60fps interactions never serialize project files.
- **\`usePluginStore\`**: Built-in, local disk-discovered, and custom JS plugins.`,
  },
  {
    number: 12,
    title: "UI Wireframes & Spatial Layout",
    category: "Data & Interfaces",
    summary: "4-zone studio layout balancing spatial canvas dominance with node graph clarity.",
    markdown: `### 12.1 Studio Viewport Grid
- **Top Bar (48px)**: Brand wordmark | Project switcher, Upload, \`.vforge\` Open/Save | Theme toggle, Plugin Manager, Architecture Spec, Export SVG.
- **Left Panel (272px)**: Tabbed **Image Tree** / **Vector Tree**, visibility toggles, create child region, merge-to-parent, and composition scope toggle.
- **Centre Panel (Flexible)**: Canvas toolbar (Raster / Vector / Overlay / Composite modes + Select, Subdivide Crop, Bezier Edit, Magic Wand tools) + Pan/Zoom Interactive Viewport.
- **Right Panel (320px)**: Tabbed Inspector (**Params & Histogram**, **Vector & Export**, **Gemini AI Tools**, **History & Meta**).
- **Bottom Panel (268px)**: ComfyUI-style **Node Graph Workspace** with typed colored sockets, cubic Bezier data cables, add-node palette, bypass/duplicate, and per-node execution timing.`,
  },
  {
    number: 13,
    title: "Component & Feature Hierarchy",
    category: "Data & Interfaces",
    summary: "Feature-based React + CSS Modules architecture.",
    markdown: `### 13.1 Feature Modules
\`\`\`text
src/renderer/
├── styles/ (variables.css, themes/dark.css, themes/light.css, global.css)
├── stores/ (useProjectStore.ts, useWorkspaceStore.ts, usePluginStore.ts)
├── shared/ (types, lib/platformBridge.ts, components/Button)
└── features/
    ├── project/      (TopBar, ProjectExplorer, projectPersistence)
    ├── canvas/       (StudioCanvas)
    ├── raster/       (rasterFilters, processingWorker)
    ├── vector/       (bezierMath, vectorisation, svgSerializer)
    ├── graph/        (NodeGraphWorkspace, graphExecutor)
    ├── plugins/      (PluginManagerModal, pluginRegistry)
    ├── ai/           (PropertiesPanel, aiClient)
    └── architecture/ (ArchitectureModal, architectureDocs)
\`\`\``,
  },
  {
    number: 14,
    title: "IPC & Platform Bridge Architecture",
    category: "Data & Interfaces",
    summary: "Strict Electron IPC channels with transparent web-preview fallback.",
    markdown: `### 14.1 Channel Contract (\`electron/shared/ipcChannels.ts\`)
- \`dialog:open-project\`, \`dialog:save-project\`, \`dialog:open-image\`, \`dialog:export-svg\`
- \`ai:detect-regions\`, \`ai:prompt-workflow\`, \`ai:optimize-svg\`
- \`plugins:discover-local\`, \`plugins:run-python\`
- \`app:get-info\`

\`platformBridge.ts\` calls \`window.vectorforge\` inside Electron and falls back cleanly to browser file pickers and \`/api/ai/*\` when running in web preview.`,
  },
  {
    number: 15,
    title: "API Contracts",
    category: "Data & Interfaces",
    summary: "Main-process & Express endpoints for AI Vision, Workflow Compilation, and SVG Optimization.",
    markdown: `### 15.1 Gemini AI Endpoints
- **Detect Regions**: Input \`{ imageDataUrl, parentName, existingChildren }\` -> Output \`{ strategySummary, regions: [{ name, category, x, y, width, height, suggestedVectorMethod, rationale }] }\`.
- **Prompt Workflow**: Input \`{ prompt, imageDataUrl?, activeNodeName, treeSummary, currentGraphNodes }\` -> Output \`{ explanation, targetProfile, vectorMethod, graphAdjustments, suggestedRegions, exportGuidelines }\`.
- **Optimize SVG**: Input \`{ regionName, pathCount, totalAnchors, targetProfile, sampleColors }\` -> Output \`{ summary, simplifyTolerance, minPathArea, smoothIterations, strokeOnly, recommendedColors, checklist }\`.`,
  },
  {
    number: 16,
    title: "CSS Design Token Architecture",
    category: "Data & Interfaces",
    summary: "VS Code-inspired CSS variables, dark/light themes, and scoped CSS Modules.",
    markdown: `### 16.1 Theme Tokens
Zero utility frameworks. Core spacing, typography, radii, and elevation live in \`styles/variables.css\`, while semantic surface, foreground, border, and accent colors switch via \`[data-theme="dark"]\` and \`[data-theme="light"]\`. Every component owns an isolated \`*.module.css\` stylesheet.`,
  },
  {
    number: 17,
    title: "State Management Design",
    category: "Data & Interfaces",
    summary: "Normalized immutable Zustand project store with decoupled ephemeral state.",
    markdown: `### 17.1 Two-Tier State Separation
1. **Persistent Document State (\`useProjectStore\`)**: Normalized \`Record<id, ImageNode>\` and \`Record<id, VectorNode>\` dictionaries enabling O(1) node updates and direct \`.vforge\` serialization.
2. **Ephemeral Viewport & Execution Cache (\`useWorkspaceStore\`)**: Pan/zoom transforms, active marquee state, and \`Record<imageNodeId, GraphExecutionSnapshot>\` live outside the serialized project tree so 60fps dragging never triggers persistence writes.`,
  },
  {
    number: 18,
    title: "Electron Security Hardening",
    category: "Roadmap & Security",
    summary: "Context isolation, sandboxing, strict CSP, and IPC frame origin verification.",
    markdown: `### 18.1 Electron Security Checklist
- \`contextIsolation: true\`, \`nodeIntegration: false\`, \`sandbox: true\`, \`webSecurity: true\`.
- All \`ipcMain.handle\` handlers assert valid \`senderFrame.url\` origin (\`file://\` or localhost dev).
- \`will-navigate\` and \`setWindowOpenHandler\` block arbitrary navigation and allow only \`https://\` external URLs via \`shell.openExternal\`.
- \`GEMINI_API_KEY\` remains exclusively in Electron main process / backend server.`,
  },
  {
    number: 19,
    title: "Performance Optimisation Strategy",
    category: "Roadmap & Security",
    summary: "Web Worker offloading, downsampled interactive previews, and CSS containment.",
    markdown: `### 19.1 Latency Budgets
- **Dedicated Raster Worker (\`processingWorker.ts\`)**: Offloads heavy bilateral denoise, K-Means quantization, and Sobel edges onto background threads using transferable \`ArrayBuffer\`s.
- **Dual-Resolution Execution**: Interactive slider drags evaluate against a capped working buffer (<50ms response), while final SVG export evaluates cleanly without blocking the UI thread.`,
  },
  {
    number: 20,
    title: "Plugin Security & Sandboxing",
    category: "Roadmap & Security",
    summary: "Capability checks, path traversal prevention, and bounded subprocess timeouts.",
    markdown: `### 20.1 Defense-in-Depth Isolation
- Python plugins executed via \`pluginHost.ts\` enforce \`path.resolve\` boundary checks inside the plugin root directory and terminate cleanly on timeout.
- Custom JS plugins run in strict mode with bounded inputs/outputs and no direct Node/Electron IPC access.`,
  },
  {
    number: 21,
    title: "Packaging & Distribution Roadmap",
    category: "Roadmap & Security",
    summary: "Electron Builder packaging for macOS, Windows, and Linux.",
    markdown: `### 21.1 Desktop Distribution
Compile main/preload with \`npm run build:electron\`, bundle renderer with \`npm run build\`, and package signed installers (\`.dmg\`, \`.exe\`, \`.AppImage\`) via \`electron-builder\`.`,
  },
  {
    number: 22,
    title: "Future AI Workflow Capabilities",
    category: "Roadmap & Security",
    summary: "Visual critic loops, semantic sublayer grouping, and generative vector inpainting.",
    markdown: `### 22.1 Next-Generation Intelligence
- **Visual Critic Loop**: Gemini compares rendered Vector Tree output against source raster regions, automatically tuning quantization k-values and simplify tolerances.
- **Semantic Path Grouping**: Automatically nests raw SVG paths into meaningful sublayers (\`Eyes\`, \`Hair\`, \`CutLines\`, \`EngraveFills\`).`,
  },
  {
    number: 23,
    title: "Testing & Maintainability Standards",
    category: "Roadmap & Security",
    summary: "Strict dual-tsconfig compilation, CSS Module isolation, and feature boundaries.",
    markdown: `### 23.1 Engineering Standards
- Separate TypeScript compilation units (\`tsconfig.json\` for renderer/Vite and \`electron/tsconfig.json\` for Electron NodeNext main/preload).
- Feature modules expose clean engines and UI without cross-feature CSS leakage or global store sprawl.`,
  },
];
