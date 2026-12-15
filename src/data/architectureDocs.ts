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
    summary: "Tauri + React/TypeScript frontend paired with Python/Rust/WASM compute workers.",
    markdown: `### 3.1 Desktop Architecture
- **Shell (Tauri v2 / Rust)**: Native OS menus, zero-copy memory-mapped file I/O for \`.vforge\` packages, local SQLite state, and secure IPC bridge (~15MB memory overhead vs ~180MB Electron).
- **Frontend Studio (React 19 + TypeScript + Canvas/SVG/Paper.js)**: Reactive 4-panel workspace, GPU-accelerated canvas pan/zoom, interactive Bezier vector manipulation, and node graph editor.
- **Compute Sidecar (Python 3.12 + FastAPI/gRPC)**:
  - *Raster*: OpenCV (\`cv2\`), Pillow, \`scikit-image\` for bilateral denoising, morphological thinning, and K-Means quantization.
  - *Vector*: Potrace bindings, \`svgpathtools\`, \`Shapely\` (exact polygon booleans, Minkowski kerf offsets, topological cleanup).
- **AI Gateway (Server-Side Gemini API)**: \`@google/genai\` Interactions API (\`gemini-4-hydrogen\`) for multimodal object detection, semantic layer naming, and natural language workflow compilation.
- **Local Storage**: SQLite (WAL mode) for asset indexing, undo/redo snapshots, and plugin registry cache + \`.vforge\` ZIP-archive project bundles.`,
  },
  {
    number: 4,
    title: "Plugin Architecture",
    category: "Core Platform",
    summary: "Multi-runtime plugin host (Python, JavaScript, WebAssembly) with zero-recompile hot loading.",
    markdown: `### 4.1 Core Platform Philosophy
Plugins are treated as primary architectural citizens—all built-in raster filters, vectorisers, selection tools, and AI actions implement the exact same \`IPluginNode\` contract as third-party add-ons.

### 4.2 Execution Runtimes
1. **JavaScript Sandbox Worker**: Isolated Web Worker / QuickJS context with transferable \`ImageData\` buffers for cross-platform UI & pixel filters.
2. **Python Sidecar Host**: Isolated per-plugin virtualenvs or shared worker pool communicating via Arrow/SharedMemory IPC for OpenCV, PyTorch, and Shapely nodes.
3. **WebAssembly (WASI)**: Near-native deterministic compute for high-throughput contour tracing, Boolean geometry (Clipper2/Skia), and DSP filters.`,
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
  "runtime": "python",
  "entrypoint": "node.py:process",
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
1. **Search Paths**: Scans \`~/.vectorforge/plugins/\`, project-local \`.vforge/plugins/\`, and bundled core manifests.
2. **Validation**: Parses \`plugin.vforge.json\`, validates JSON Schema against \`CORE_SDK_VERSION\`, verifies checksum/signature, and checks runtime availability.
3. **Compatibility Matrix**: Enforces SemVer major-version lock (\`^1.x\`). Incompatible or missing-runtime plugins appear disabled in the Plugin Manager with actionable diagnostics rather than crashing startup.
4. **Hot Registration**: File-watcher emits \`plugin:discovered\` / \`plugin:updated\` events, immediately populating the Node Graph palette.`,
  },
  {
    number: 7,
    title: "Processing Graph Design",
    category: "Core Platform",
    summary: "Typed DAG execution, dirty-subtree invalidation, bypass mode, and intermediate inspection.",
    markdown: `### 7.1 Topological Execution & Caching
Each \`ImageNode\` owns an isolated \`ProcessingGraph\`. Execution computes Kahn's topological sort, detects cycles prior to edge commit, and hashes \`(inputHash + serializedParams + pluginVersion)\` for each node. Editing a downstream \`Bezier Simplify\` slider re-evaluates only downstream vector nodes in <4ms without re-running expensive raster denoise/quantization passes.

### 7.2 Non-Destructive Operations
Nodes support **Bypass/Disable** (transparently forwarding primary \`RasterImage\` or \`VectorDocument\` streams), **Duplicate**, **Disconnect**, and **Intermediate Buffer Inspection** directly on the central canvas.`,
  },
  {
    number: 8,
    title: "Image Tree Design",
    category: "Core Platform",
    summary: "Arbitrary-depth spatial region hierarchy, crop inheritance, and parent merge semantics.",
    markdown: `### 8.1 Spatial Hierarchy
The root node owns the canonical full-resolution raster asset. Child nodes store normalized parent-relative and root-relative bounding boxes (\`NormalizedRect\`) plus optional pixel overrides or feathered \`SelectionMask\` clips.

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
Manual Bezier edits (anchor move, handle tangent drag, point insert/delete, path simplify/offset/boolean) are stored as parametric modifiers or versioned vector layers so upstream raster re-runs never silently destroy hand-tuned curves without user confirmation.`,
  },
  {
    number: 10,
    title: "Project File Format (.vforge)",
    category: "Data & Interfaces",
    summary: "Self-contained ZIP-structured archive bundling source rasters, trees, graphs, and plugin pins.",
    markdown: `### 10.1 Container Layout
\`.vforge\` is an open ZIP archive (\`application/vnd.vectorforge+zip\`) containing:
- \`manifest.json\`: Format version, project metadata, root dimensions, export settings.
- \`trees/image_tree.json\` & \`trees/vector_tree.json\`: Full hierarchical node definitions and Bezier paths.
- \`graphs/*.json\`: Per-node Processing Graphs and parameter states.
- \`assets/originals/*\`: Lossless original raster files + region caches.
- \`plugins/lock.json\`: Pinned plugin IDs, versions, and optional embedded JS/WASM plugins for deterministic portability.
- \`history/journal.jsonl\`: Append-only operation history log.`,
  },
  {
    number: 11,
    title: "Database Schema (SQLite)",
    category: "Data & Interfaces",
    summary: "Local workspace index, node graph cache, undo journal, and plugin registry tables.",
    markdown: `### 11.1 Core Tables
\`\`\`sql
CREATE TABLE projects (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, root_width INTEGER, root_height INTEGER,
  export_settings_json TEXT NOT NULL, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE image_nodes (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, parent_id TEXT,
  name TEXT NOT NULL, bounds_json TEXT NOT NULL, source_asset_ref TEXT NOT NULL,
  vector_node_id TEXT NOT NULL, graph_json TEXT NOT NULL, metadata_json TEXT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
CREATE TABLE vector_nodes (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, image_node_id TEXT NOT NULL,
  linked_to_raster INTEGER DEFAULT 1, document_json TEXT NOT NULL
);
CREATE TABLE plugins (
  id TEXT PRIMARY KEY, version TEXT NOT NULL, runtime TEXT NOT NULL,
  manifest_json TEXT NOT NULL, enabled INTEGER DEFAULT 1, install_path TEXT
);
CREATE TABLE operation_history (
  id TEXT PRIMARY KEY, node_id TEXT NOT NULL, action TEXT NOT NULL,
  snapshot_ref TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
\`\`\``,
  },
  {
    number: 12,
    title: "UI Wireframes & Spatial Layout",
    category: "Data & Interfaces",
    summary: "4-zone studio layout balancing spatial canvas dominance with node graph clarity.",
    markdown: `### 12.1 Studio Viewport Grid
- **Top Bar (48px)**: Brand wordmark | Project switcher, Upload, \`.vforge\` Open/Save | Plugin Manager, Architecture Spec, Export SVG.
- **Left Panel (272px)**: Tabbed **Image Tree** / **Vector Tree**, visibility toggles, create child region, merge-to-parent, and composition scope toggle.
- **Centre Panel (Flexible)**: Canvas toolbar (Raster / Vector / Overlay / Composite modes + Select, Subdivide Crop, Bezier Edit, Magic Wand tools) + Pan/Zoom Interactive Viewport.
- **Right Panel (320px)**: Tabbed Inspector (**Params & Histogram**, **Vector & Export**, **Gemini AI Tools**, **History & Meta**).
- **Bottom Panel (268px)**: ComfyUI-style **Node Graph Workspace** with typed colored sockets, cubic Bezier data cables, add-node palette, bypass/duplicate, and per-node execution timing.`,
  },
  {
    number: 13,
    title: "Component Hierarchy",
    category: "Data & Interfaces",
    summary: "Modular React + TypeScript component decomposition.",
    markdown: `### 13.1 React Tree
\`\`\`
App (StudioShell + ProjectStateProvider)
├── TopBar
├── WorkspaceLayout
│   ├── ProjectExplorer (LeftPanel)
│   │   ├── ImageTreeView (recursive TreeNodeRow)
│   │   └── VectorTreeView (linked path inspector)
│   ├── StudioCanvas (CentrePanel)
│   │   ├── CanvasModeBar (Raster | Vector | Overlay | Composite)
│   │   ├── ViewportLayer (Pan/Zoom SVG + Raster layers)
│   │   ├── RegionCropOverlay (interactive subdivision marquee)
│   │   └── BezierEditOverlay (interactive anchor & tangent handles)
│   ├── PropertiesPanel (RightPanel)
│   │   ├── NodeParamsInspector + LuminanceHistogram
│   │   ├── VectorExportPanel (profile presets & SVG metrics)
│   │   ├── GeminiAIToolsPanel (Detect Regions, Optimize, Prompt)
│   │   └── HistoryMetadataTab
│   └── NodeGraphWorkspace (BottomPanel)
│       ├── GraphCanvas (pan/drag nodes + SVG bezier cables)
│       ├── NodeCard (typed sockets + inline status)
│       └── AddNodePaletteMenu
└── Modals (PluginManagerModal, ArchitectureModal)
\`\`\``,
  },
  {
    number: 14,
    title: "Class & Module Diagrams",
    category: "Data & Interfaces",
    summary: "Object-oriented and functional boundaries across UI, Graph Engine, and Plugin Host.",
    markdown: `### 14.1 Key Interfaces
- \`GraphExecutor\`: \`topologicalSort(graph) -> OrderedNodes\`, \`execute(imageNode, plugins) -> GraphExecutionSnapshot\`.
- \`PluginRegistry\`: \`discover()\`, \`validateCompatibility(manifest)\`, \`register(manifest)\`, \`executeCustomJs(manifest, inputs, params)\`.
- \`VectorisationKernel\`: \`traceOutline()\`, \`traceCentreline()\`, \`tracePolygon()\`, \`traceBlueprint()\`, \`rdpSimplify()\`, \`fitBezierPoints()\`.
- \`TreeManager\`: \`subdivideNode(parentId, bounds, name)\`, \`mergeChildIntoParent(childId)\`, \`syncVectorNode(imageNodeId, doc)\`.`,
  },
  {
    number: 15,
    title: "API Contracts",
    category: "Data & Interfaces",
    summary: "Client-server REST/IPC endpoints for AI Vision, Workflow Compilation, and SVG Optimization.",
    markdown: `### 15.1 Backend Endpoints
- \`POST /api/ai/detect-regions\`: Input \`{ imageDataUrl, parentName, existingChildren }\` -> Output \`{ strategySummary, regions: [{ name, category, x, y, width, height, suggestedVectorMethod, rationale }] }\`.
- \`POST /api/ai/prompt-workflow\`: Input \`{ prompt, imageDataUrl?, activeNodeName, treeSummary, currentGraphNodes }\` -> Output \`{ explanation, targetProfile, vectorMethod, graphAdjustments, suggestedRegions, exportGuidelines }\`.
- \`POST /api/ai/optimize-svg\`: Input \`{ regionName, pathCount, totalAnchors, targetProfile, sampleColors }\` -> Output \`{ summary, simplifyTolerance, minPathArea, smoothIterations, strokeOnly, recommendedColors, checklist }\`.`,
  },
  {
    number: 16,
    title: "Event System",
    category: "Data & Interfaces",
    summary: "Typed event bus decoupling tree mutations, graph invalidation, and plugin lifecycle.",
    markdown: `### 16.1 Event Channels
- \`tree:nodeSelected\`, \`tree:regionCreated\`, \`tree:regionMerged\`, \`tree:visibilityChanged\`
- \`graph:nodeAdded\`, \`graph:paramChanged\`, \`graph:edgeConnected\`, \`graph:executionCompleted\`
- \`vector:pathEdited\`, \`vector:syncedFromGraph\`
- \`plugin:registered\`, \`plugin:toggled\`, \`plugin:error\`
- \`project:saved\`, \`project:loaded\``,
  },
  {
    number: 17,
    title: "State Management Design",
    category: "Data & Interfaces",
    summary: "Normalized immutable project store with decoupled high-frequency canvas interaction state.",
    markdown: `### 17.1 Two-Tier State Separation
1. **Persistent Document State (\`VForgeProject\`)**: Normalized \`Record<id, ImageNode>\` and \`Record<id, VectorNode>\` dictionaries enabling O(1) node updates, instant undo/redo diffs, and direct \`.vforge\` serialization.
2. **Ephemeral Viewport & Execution Cache**: Pan/zoom transforms, active marquee drag coordinates, hovered Bezier handles, and \`Record<imageNodeId, GraphExecutionSnapshot>\` live outside the serialized project tree so 60fps canvas dragging never triggers persistence writes.`,
  },
  {
    number: 18,
    title: "MVP Roadmap",
    category: "Roadmap & Security",
    summary: "Phase 1 milestones delivering core hierarchical decomposition, graph execution, and SVG export.",
    markdown: `### 18.1 MVP Scope (Weeks 1–8)
- **Weeks 1–2**: Core Image Tree & Vector Tree data structures, region cropping, and parent merge.
- **Weeks 3–4**: Typed Node Graph Editor + core Raster (Contrast, Denoise, Quantize, Threshold) and Vector (Outline, Centreline, Simplify) plugins.
- **Weeks 5–6**: Multi-mode Canvas (Raster/Vector/Overlay/Composite) with interactive Bezier anchor & handle editing.
- **Weeks 7–8**: \`.vforge\` project save/load, SVG export, and Gemini AI region detection & workflow prompting.`,
  },
  {
    number: 19,
    title: "Version 1.0 Roadmap",
    category: "Roadmap & Security",
    summary: "Desktop Tauri packaging, Python OpenCV/Potrace/Shapely sidecar, and fabrication presets.",
    markdown: `### 19.1 v1.0 Production Milestones (Months 3–6)
- Native Tauri v2 desktop builds (macOS, Windows, Linux) with SQLite WAL persistence and memory-mapped 16-bit/channel TIFF/PNG support.
- High-precision Python compute sidecar integrating Potrace, Shapely exact polygon Booleans, and ezdxf / G-code / PES embroidery exporters.
- Multi-threaded background graph scheduler with tile-based caching for 8K+ illustrations.`,
  },
  {
    number: 20,
    title: "Plugin Marketplace Roadmap",
    category: "Roadmap & Security",
    summary: "Signed plugin registry, dependency resolution, and community SDK tooling.",
    markdown: `### 20.1 Ecosystem Rollout
- **CLI Scaffolding (\`vforge-sdk init\`)**: Generates typed Python/JS/WASM plugin templates with automated test harnesses.
- **Curated Registry**: Verified plugin directory with compatibility badges, sample graphs, and automated security scanning.
- **One-Click Install**: In-app Plugin Manager installs signed \`.vfplugin\` archives directly into isolated per-plugin environments.`,
  },
  {
    number: 21,
    title: "Security Model for Third-Party Plugins",
    category: "Roadmap & Security",
    summary: "Capability-based permissions, WASI/Worker sandboxing, and manifest signing.",
    markdown: `### 21.1 Defense-in-Depth Isolation
- **Capability Grants**: Plugins must declare \`fs:read\`, \`network\`, or \`ai\` permissions in \`plugin.vforge.json\`; pure pixel/vector nodes receive zero filesystem or network access.
- **Runtime Sandboxing**: JS plugins run inside strict Web Workers/QuickJS isolates without DOM or \`window\` access; WASM plugins run under WASI with explicit memory ceilings and execution timeouts.
- **Code Signing & Checksums**: Marketplace packages are Ed25519-signed and SHA-256 verified before execution.`,
  },
  {
    number: 22,
    title: "Performance Optimisation Strategy",
    category: "Roadmap & Security",
    summary: "Downsampled interactive previews, content-addressed graph caching, and worker offloading.",
    markdown: `### 22.1 Latency Budgets
- **Dual-Resolution Execution**: Interactive slider drags evaluate against a capped 360–512px working buffer (<25ms response), while final SVG export triggers full-resolution background evaluation.
- **Content-Addressed Memoization**: Each GraphNode caches output keyed by upstream hash + parameter tuple, avoiding redundant pixel loops.
- **Zero-Copy Transfers**: \`OffscreenCanvas\` and transferable \`ArrayBuffer\`s prevent main-thread UI stutter during heavy quantization or contour tracing.`,
  },
  {
    number: 23,
    title: "Future AI Workflow Capabilities",
    category: "Roadmap & Security",
    summary: "Semantic vector diffusion, iterative visual critic loops, and multi-agent fabrication prep.",
    markdown: `### 23.1 Next-Generation Intelligence
- **Visual Critic Loop**: Gemini compares rendered Vector Tree output against the source raster region, automatically tuning quantization k-values and simplify tolerances until perceptual delta converges.
- **Semantic Path Grouping**: Automatically nests raw SVG paths into meaningful anatomical/architectural sublayers (\`Eyes\`, \`Hair\`, \`Joints\`, \`CutLines\`, \`EngraveFills\`).
- **Generative Vector Inpainting**: Reconstructs occluded background regions when foreground character nodes are separated from composite artwork.`,
  },
];
