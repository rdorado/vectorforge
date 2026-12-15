# VectorForge

**VectorForge** is a non-destructive, hierarchical raster-to-vector studio built with React 19, TypeScript, Tailwind CSS v4, Express, and the `@google/genai` Interactions API.

Unlike single-pass raster-to-SVG converters, VectorForge decomposes raster artwork into an arbitrary-depth **Image Tree** where every spatial region maintains its own editable **Processing Graph** (ComfyUI-style typed DAG) and a synchronized **Vector Tree** node with interactive cubic Bézier editing and Gemini AI-assisted workflows.

---

## Table of Contents

1. [Quick Start & Commands](#1-quick-start--commands)
2. [Repository Structure](#2-repository-structure)
3. [Core Architecture & Mental Model](#3-core-architecture--mental-model)
4. [Domain Model & State Management](#4-domain-model--state-management)
5. [Processing Graph Engine](#5-processing-graph-engine)
6. [Raster & Vectorisation Algorithms](#6-raster--vectorisation-algorithms)
7. [Plugin Architecture & Multi-Runtime SDK](#7-plugin-architecture--multi-runtime-sdk)
8. [Backend Server & Gemini AI API Contracts](#8-backend-server--gemini-ai-api-contracts)
9. [UI Components Guide](#9-ui-components-guide)
10. [Developer & Agent Gotchas](#10-developer--agent-gotchas)

---

## 1. Quick Start & Commands

### Environment Variables
See `.env.example`:
- `GEMINI_API_KEY`: Required on the server (`server.ts`) for `/api/ai/*` endpoints. Never expose this to client code.
- `APP_URL`: Optional hosted URL reference.

### NPM Scripts (`package.json`)
| Command | Action | Notes |
| --- | --- | --- |
| `npm run dev` | `tsx server.ts` | Starts Express on port `3000` with Vite HMR middleware mounted. |
| `npm run build` | `vite build` | Bundles client into `dist/` and copies `src/assets` into `dist/src/assets`. |
| `npm start` | `node server.ts` | Runs `server.ts` directly (set `NODE_ENV=production` to serve `dist/`). |
| `npm run lint` | `tsc --noEmit` | Type-checks the entire TypeScript codebase. |
| `npm run clean` | `rm -rf dist server.js` | Removes build artifacts. |

### Tech Stack
- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `motion`
- **Backend**: Node.js, Express 4, `@google/genai` (`^2.4.0`), `dotenv`, `tsx`
- **Bundler**: Vite 8 (`vite.config.ts` disables file-watching/HMR when `DISABLE_HMR=true`)

---

## 2. Repository Structure

```text
/
├── index.html                        # Entry HTML; loads Plus Jakarta Sans, DM Sans, JetBrains Mono
├── metadata.json                     # App metadata & capability declarations
├── package.json                      # Scripts & dependencies
├── server.ts                         # Express server, Vite middleware, and Gemini /api/ai/* endpoints
├── tsconfig.json                     # TS config (ES2022, react-jsx, @/* path alias)
├── vite.config.ts                    # Vite + Tailwind plugin + custom src/assets build copy plugin
├── .env.example                      # Environment variable template
└── src/
    ├── main.tsx                      # React root mount
    ├── index.css                     # Tailwind v4 @import, studio dark tokens, grid/checkerboard CSS
    ├── App.tsx                       # Root studio state orchestrator, persistence, and panel wiring
    ├── types/
    │   └── vectorforge.ts            # Canonical TypeScript domain model & typed socket colors
    ├── engine/
    │   ├── imageProcessing.ts        # Pixel-level raster filters, contour/centreline tracing, Bézier math, SVG export
    │   ├── pluginRegistry.ts         # Plugin SDK manifest catalog, port validator, custom JS sandbox runner
    │   └── graphExecutor.ts          # Topological DAG evaluator for ProcessingGraph instances
    ├── data/
    │   ├── defaultProject.ts         # Built-in sample artworks, standard 7-node graph, project factories
    │   └── architectureDocs.ts       # Structured 23-part engineering specification viewed in ArchitectureModal
    ├── components/
    │   ├── TopBar.tsx                # 3-zone header: samples, image/project import, .vforge save, modals, SVG export
    │   ├── ProjectExplorer.tsx       # Left panel: recursive Image Tree, linked Vector Tree, scope selector
    │   ├── StudioCanvas.tsx          # Center panel: Raster/Vector/Overlay/Composite viewport, crop & Bézier tools
    │   ├── PropertiesPanel.tsx       # Right panel: Node params, histogram, vector/export profiles, Gemini AI, history
    │   ├── NodeGraphWorkspace.tsx    # Bottom panel: ComfyUI-style draggable node graph & Bezier cable wiring
    │   ├── PluginManagerModal.tsx    # Plugin Manager + live JavaScript SDK plugin creator
    │   └── ArchitectureModal.tsx     # Searchable reader & Markdown exporter for the 23 architecture deliverables
    └── assets/
        └── images/                   # Bundled sample artwork JPEGs
```

---

## 3. Core Architecture & Mental Model

VectorForge is built around three synchronized structures:

1. **Image Tree (`imageNodes`)**:
   - A recursive spatial hierarchy starting from `rootImageNodeId` (`"img-root"`).
   - Every child `ImageNode` stores a normalized bounding rectangle (`bounds: NormalizedRect` in `0..1` root-artwork coordinates) and a cropped `sourceImageUrl` (`data:image/png;base64,...`).
   - Users can subdivide any node infinitely (via canvas marquee drag, quick inset split, Magic Wand, or Gemini object detection) and merge child nodes back into their parent.

2. **Vector Tree (`vectorNodes`)**:
   - Mirrors the Image Tree 1:1 via `imageNode.vectorNodeId <-> vectorNode.imageNodeId`.
   - When `vectorNode.linkedToRaster === true`, re-running an `ImageNode`'s Processing Graph automatically overwrites `vectorNode.document` with the newly traced `VectorDocumentData`.
   - When a user manually drags Bézier anchors/handles on the canvas (`StudioCanvas`) or toggles the link lock off in `ProjectExplorer`, `linkedToRaster` flips to `false` so manual vector edits are preserved against upstream raster updates until re-linked.

3. **Processing Graph (`imageNode.graph`)**:
   - Every `ImageNode` owns its own independent ComfyUI-style `ProcessingGraph` (`nodes: GraphNode[]`, `edges: GraphEdge[]`).
   - Default pipeline created by `createStandardProcessingGraph`:
     `Region Image (raster.input)` → `Contrast (raster.contrast)` → `Denoise (raster.denoise)` → `Color Reduction (raster.quantize)` → `Trace SVG (vector.trace_svg)` → `Bezier Simplify (vector.simplify)` → `Export (utility.export)`.

---

## 4. Domain Model & State Management

All types are defined in `src/types/vectorforge.ts`.

### Key Data Structures
- **`VForgeProject`**: Root serializable project object (saved/loaded as `.vforge` JSON in the web studio, and auto-persisted to `localStorage` under `vectorforge_active_project_v1`).
- **`ImageNode`**:
  - `bounds`: `{ x, y, width, height }` normalized `[0..1]` relative to the root artwork.
  - `sourceImageUrl`: Pre-cropped PNG data URL (`maxDim` 720px for root, 480px for children).
  - `graph`: Independent `ProcessingGraph`.
  - `history`: Append-only `OperationHistoryEntry[]`.
- **`VectorDocumentData`**:
  - `paths: VectorPathEntity[]` where each path has `points: BezierPoint[]` (`x`, `y`, `inHandle`, `outHandle`, `isCorner`), `closed`, `fill`, `stroke`, `strokeWidth`, `area`, `visible`.
- **`GraphExecutionSnapshot`** (ephemeral state in `App.tsx`, **not** persisted in `.vforge`):
  - Holds `nodeResults` (per-node `durationMs`, intermediate `imagePreviewUrl`, or `error`), `finalRaster` (with 32-bin RGB + luminance histogram), `finalVector`, and `finalMask`.

### Coordinate Projection Note
When creating a child region from a canvas crop in `StudioCanvas.tsx`:
- If `scope === "single"`, the viewport displays only `selectedImageNode`, so the local drag rectangle `[0..1]` is projected into root space via:
  ```ts
  rootRect.x = parentBounds.x + localRect.x * parentBounds.width
  ```
- If `scope === "subtree"` or `"composite"`, the stage already represents the full root artwork (`0..1`), so `parentBounds` is `{ x: 0, y: 0, width: 1, height: 1 }`.

---

## 5. Processing Graph Engine

Implemented in `src/engine/graphExecutor.ts` via `executeImageNodeGraph(imageNode, plugins)`.

### Execution Lifecycle
1. **Base Buffer**: Loads `imageNode.sourceImageUrl` into a working `ImageData` capped at `maxDim = 360` pixels for sub-50ms interactive responsiveness.
2. **Topological Sort**: `topologicalSort` performs Kahn's algorithm over `graph.nodes` and `graph.edges`. Disconnected nodes are appended at the end so they don't get dropped.
3. **Input Resolution**: For each node, incoming edges populate `inputs[edge.targetPortId]` from upstream `portOutputs`. If a node has no connected raster/vector input, the engine falls back to `lastRaster` / `lastVector` so partial graphs remain resilient.
4. **Bypass / Disabled Nodes**: If `gNode.disabled === true` or `plugins[gNode.pluginId]?.enabled === false`, the node passes through `inputs.image` or `inputs.vector` untouched (`durationMs: 0`).
5. **Output Caching & Histograms**: Every `ImageData` output is converted to a preview data URL (`imagePreviewUrl`), and at the end of the graph `computeHistogram(lastRaster)` computes the 32-bin histogram for the Inspector.

### Wiring Rules (`App.tsx` & `NodeGraphWorkspace.tsx`)
- Connections are validated by `canConnectPorts(sourceType, targetType)` (strict equality of `DataType`).
- Each target input port accepts one incoming edge; connecting a new wire to an occupied target input port automatically replaces the previous edge on that port.
- Clicking any wire on the graph canvas deletes that edge.

---

## 6. Raster & Vectorisation Algorithms

Implemented purely in TypeScript/Canvas2D inside `src/engine/imageProcessing.ts` (zero external native dependencies required in the browser).

### Raster Filters
- `applyContrastBrightness(src, contrast, brightness)`
- `applyLevelsGamma(src, blackPoint, whitePoint, gamma)`
- `applyBoxBlur(src, radius)` (separable horizontal + vertical pass, radius `0..6`)
- `applySharpen(src, amount)` (unsharp mask using 1px blur residual)
- `applyDenoise(src, strength)` (3×3 edge-preserving bilateral-style luminance/color distance threshold)
- `applyThreshold(src, threshold, invert)` (BT.601 luminance binarization)
- `applyColorQuantization(src, colorsCount)` (sampled deterministic-init K-Means, 5 iterations, `2..16` colors)
- `applySobelEdgeDetect(src, sensitivity)` (3×3 Sobel $G_x / G_y$ magnitude)
- `applyBackgroundRemoval(src, tolerance)` (4-corner background color estimation + feathered alpha keying)
- `createSelectionMaskFromMagicWand(src, seedXNorm, seedYNorm, tolerance)` (BFS flood fill returning amber mask preview + tight `NormalizedRect` bounds)

### Vectorisation Pipeline (`traceVectorDocument`)
Supports 5 algorithmic modes (plus AI-assisted configuration):
- **`outline` / `polygon` / `map`**:
  1. Downsamples working image to ~100–200px based on `detail` (`1..10`) and projects coordinates back to `targetWidth × targetHeight`.
  2. Quantizes colors (`5` for `polygon`, `6` for `outline`, `7` for `map`).
  3. Heuristic background filter: skips the most frequent color if it covers `> 34%` of the region and has luminance `> 205`.
  4. Extracts closed outer contours per color bucket via directed boundary edge walking (`extractBinaryContours`).
  5. Discards micro-regions (`area < 28`), simplifies vertices with Ramer-Douglas-Peucker (`rdpSimplify`), and fits smooth cubic Bézier handles (`fitBezierPoints` with `tension = 0` for `polygon`, `0.35` for `map`, `0.52` for `outline`).
  6. Sorts paths descending by area so larger background shapes render behind smaller foreground details.
- **`centreline` / `blueprint`**:
  1. `blueprint` first runs `applySobelEdgeDetect` and inverts edges; `centreline` thresholds dark strokes (`l < 140`).
  2. Applies 2 morphological thinning passes (Zhang-Suen transition rules) in `traceCentrelinePaths`.
  3. Chains 8-connected skeleton pixels into open polylines, simplifies via RDP, and outputs open stroked paths (`fill: "none"`).

### Post-Trace Vector Operators
- `simplifyVectorDocument(doc, tolerance)`
- `smoothVectorDocument(doc, iterations, tension)` (Chaikin corner cutting + Bézier tangent fitting)
- `cleanupVectorDocument(doc, minArea)`
- `offsetVectorDocument(doc, offsetPx)` (centroid-radial contour expansion/contraction)
- `serializeVectorDocumentToSvg(doc, strokeOnly, title)` (emits standard `<svg>` with `<path id data-name d fill stroke stroke-width opacity />`)

---

## 7. Plugin Architecture & Multi-Runtime SDK

Defined in `src/engine/pluginRegistry.ts` and exposed in the UI via `src/components/PluginManagerModal.tsx`.

### Typed Socket System (`DataType`)
`DATA_TYPE_COLORS` maps each port type to a distinct cable/socket color:
- `RasterImage` (`#3B82F6`)
- `VectorDocument` (`#10B981`)
- `VectorPath` (`#34D399`)
- `SelectionMask` (`#F59E0B`)
- `ProjectNode` (`#8B5CF6`)
- `Metadata` (`#94A3B8`)
- `Text` (`#38BDF8`)
- `Prompt` (`#EC4899`)
- `AIResult` (`#A855F7`)
- `File` (`#64748B`)

### Plugin Manifest Contract (`PluginManifest`)
Every node (built-in or third-party) uses the same manifest interface:
```ts
interface PluginManifest {
  id: string;
  name: string;
  description: string;
  author: string;
  category: "Raster" | "Vector" | "Selection" | "AI" | "Utility";
  version: string;
  sdkVersion: string; // Validated against CORE_SDK_VERSION = "1.2.0" (major version must be 1)
  runtime: "builtin" | "javascript" | "python-spec" | "wasm-spec";
  inputs: PortDefinition[];
  outputs: PortDefinition[];
  parameters: PluginParameterSchema[]; // Auto-generates UI controls in PropertiesPanel
  enabled: boolean;
  compatible: boolean;
  compatibilityNote?: string;
  customCode?: string;
}
```

### Runtime Execution Behavior
| Runtime | Where Executed | Behavior in Current Codebase |
| --- | --- | --- |
| `"builtin"` | `src/engine/graphExecutor.ts` | Dispatched by `gNode.pluginId` in the `switch` statement inside `executeImageNodeGraph`. |
| `"javascript"` | `executeCustomJsPlugin` (`pluginRegistry.ts`) | Hot-compiled in-browser via `new Function("inputs", "params", ...)` with `"use strict"`. Expects `function process(inputs, params)` returning `{ image }` or `{ vector }`. Includes `community.blueprint_tint` as a live example, and users can write & install new JS plugins in `PluginManagerModal`. |
| `"python-spec"` / `"wasm-spec"` | Spec manifest (e.g. `community.py_svg_packer`) | Represents desktop sidecar / WASI plugin contracts (`OpenCV`, `Shapely`, `Potrace`). In this browser-hosted build, `validatePluginCompatibility` validates their SDK version and `graphExecutor.ts` gracefully passes upstream `vector` or `image` data through (`default` branch) so graphs referencing them remain runnable without errors. |

### How to Add a New Built-In Node
1. Add a `PluginManifest` entry to `BUILTIN_PLUGINS` in `src/engine/pluginRegistry.ts`.
2. Add its execution case in `switch (gNode.pluginId)` inside `src/engine/graphExecutor.ts`.
3. `NodeGraphWorkspace` (Add Node menu) and `PropertiesPanel` (slider/select/boolean/color/text controls) will pick it up automatically.

### How to Create a Custom JS Plugin at Runtime
Open **Plugins → Write & Install Custom JS Plugin** in the UI and define:
```js
function process({ image }, params) {
  const out = new ImageData(image.width, image.height);
  // mutate out.data ...
  return { image: out };
}
```
Wait-free hot registration immediately adds it to the **Add Node** menu in `NodeGraphWorkspace`.

---

## 8. Backend Server & Gemini AI API Contracts

`server.ts` runs Express on `0.0.0.0:3000`. All `@google/genai` calls are strictly server-side using:
```ts
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});
```
All endpoints use `ai.interactions.create` with `model: "gemini-4-hydrogen"`, `store: false`, and strict JSON Schema `response_format`.

### Endpoints

1. **`GET /api/health`**
   - Returns `{ ok: true, hasGeminiKey: boolean }`.

2. **`POST /api/ai/detect-regions`**
   - **Body**: `{ imageDataUrl: string, parentName?: string, existingChildren?: string[] }`
   - **Response**:
     ```json
     {
       "strategySummary": "string",
       "regions": [
         {
           "name": "string",
           "category": "string",
           "x": 0.1, "y": 0.1, "width": 0.3, "height": 0.4,
           "suggestedVectorMethod": "outline | centreline | polygon | blueprint | map",
           "rationale": "string"
         }
       ]
     }
     ```
   - **Frontend consumer**: `PropertiesPanel.tsx` → `onApplyDetectedRegions` in `App.tsx`, which maps region-relative coordinates to root coordinates and spawns child `ImageNode` + `VectorNode` pairs.

3. **`POST /api/ai/prompt-workflow`**
   - **Body**: `{ prompt: string, imageDataUrl?: string, activeNodeName?: string, treeSummary?: string, currentGraphNodes?: Array<{ id, pluginId, label }> }`
   - **Response**: `{ explanation, targetProfile, vectorMethod, graphAdjustments: [{ pluginId, action, paramsJson, reason }], suggestedRegions: [{ name, x, y, width, height }], exportGuidelines: string[] }`
   - **Frontend consumer**: `PropertiesPanel.tsx` → `onApplyAIWorkflowPlan` in `App.tsx`, which updates `exportSettings`, configures/enables/disables matching graph nodes, appends an `OperationHistoryEntry`, and creates suggested child regions.

4. **`POST /api/ai/optimize-svg`**
   - **Body**: `{ regionName?: string, pathCount?: number, totalAnchors?: number, targetProfile?: string, sampleColors?: string[] }`
   - **Response**: `{ summary, simplifyTolerance, minPathArea, smoothIterations, strokeOnly, recommendedColors, checklist: string[] }`
   - **Frontend consumer**: `PropertiesPanel.tsx` applies the returned values directly to `vector.simplify`, `raster.quantize`, and `exportSettings.strokeOnly`.

---

## 9. UI Components Guide

- **`TopBar.tsx`**: Sample artwork switcher (`Knight & Castle Scene` and `Summit Dynamics Emblem`), raster file upload (`Import Image`), `.vforge` JSON file load/save, **Plugins** modal trigger, **Architecture** modal trigger, and **Export SVG** CTA.
- **`ProjectExplorer.tsx`** (Left, `272px`):
  - Switches between **Image Tree** and **Vector Tree**.
  - Controls `View Scope`: `Region` (selected node only), `Subtree` (selected node + descendants), `All` (full composition).
  - Supports double-click inline rename, expand/collapse, visibility toggle, child subdivision, merge-back-into-parent (`handleMergeChildIntoParent`), and raster-vector link lock toggling.
- **`StudioCanvas.tsx`** (Center, flex-1):
  - 4 rendering modes: `Raster`, `Vector`, `Overlay` (35% raster + 88% vector), `Composite` (25% raster + stacked visible vector layers).
  - 4 tools: `Pan / Select`, `Subdivide Crop` (drag bounding box), `Bezier Nodes` (click path → drag anchors or `inHandle`/`outHandle` control circles, delete anchor), `Magic Wand` (click pixel → creates/updates `selection.magic_wand` node).
- **`PropertiesPanel.tsx`** (Right, `320px`):
  - `Params`: Auto-renders controls for `selectedGraphNode` + 32-bin luminance histogram.
  - `Vector`: Tracing method quick-switch, export target profiles (`Web`, `Laser Cutting`, `CNC`, `Embroidery`, `Game Assets`, `General`), hairline stroke-only toggle, per-path visibility list, region SVG download.
  - `AI Tools`: Gemini object detection, SVG optimization, and natural-language workflow command prompt.
  - `History`: Node ID, normalized bounds, tags, and timestamped operation history.
- **`NodeGraphWorkspace.tsx`** (Bottom, `268px`):
  - Pan canvas, drag nodes, drag typed output sockets to compatible input sockets, click wires to delete, toggle bypass (`Power`/`EyeOff`), duplicate, delete, search & add installed plugins, and trigger manual re-execution.
- **`PluginManagerModal.tsx` & `ArchitectureModal.tsx`**:
  - Plugin filtering/toggling/JS SDK authoring and searchable viewer + Markdown download for all 23 architectural specifications in `src/data/architectureDocs.ts`.

---

## 10. Developer & Agent Gotchas

- **Sample Image Assets in Production**: Sample images live in `src/assets/images/*.jpg` and are referenced by string URLs (`/src/assets/images/...`) in `src/data/defaultProject.ts`. Do **not** remove the `copy-unbundled-src-assets` plugin in `vite.config.ts`, or those URLs will 404 in `dist/` builds. Also never import `.jpg` files in `server.ts`.
- **Single Input Wire Per Port**: `handleConnectEdge` in `App.tsx` intentionally replaces any existing edge targeting the same `(targetNodeId, targetPortId)` pair.
- **Manual Bézier Edits Lock Auto-Trace**: Dragging any anchor or handle in `StudioCanvas` sets `vectorNode.linkedToRaster = false` so changing upstream sliders won't silently overwrite manual curve edits until the user re-clicks the link icon in the **Vector Tree**.
- **`.vforge` Format**: In this web app, `.vforge` files are serialized as formatted JSON (`VForgeProject`) containing embedded base64 PNG region snapshots. See Deliverable #10 in `src/data/architectureDocs.ts` for the planned desktop ZIP container layout.
- **No Unwired Python/WASM Execution in Browser**: `runtime: "python-spec"` plugins are schema-validated manifests that act as passthroughs in browser execution (`graphExecutor.ts`); real pixel/vector transforms run in TypeScript (`imageProcessing.ts`) or custom `"javascript"` plugins (`executeCustomJsPlugin`).
- **`localStorage` Quota**: `App.tsx` wraps `localStorage.setItem(STORAGE_KEY, ...)` in a `try/catch` because importing very large high-resolution rasters may exceed browser `localStorage` limits without crashing the session.
