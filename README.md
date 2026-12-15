# VectorForge

**VectorForge** is a non-destructive, hierarchical raster-to-vector desktop studio built on **Electron** (Main / Preload / Renderer), **React 19**, **TypeScript**, **Zustand**, **CSS Modules**, and the **`@google/genai`** Interactions API.

Unlike single-pass raster-to-SVG converters, VectorForge decomposes raster artwork into an arbitrary-depth **Image Tree** where every spatial region owns an independent **Processing Graph** (ComfyUI-style typed DAG) and a synchronized **Vector Tree** node with interactive cubic Bézier editing and Gemini AI-assisted workflows.

---

## Table of Contents

1. [Installation & Setup (Linux & Windows)](#1-installation--setup-linux--windows)
2. [Debugging Guide](#2-debugging-guide)
3. [How to Add New Python Components (Plugins)](#3-how-to-add-new-python-components-plugins)
4. [User Functionalities & Studio Guide](#4-user-functionalities--studio-guide)
5. [Repository Structure](#5-repository-structure)
6. [Electron Architecture, IPC & Security](#6-electron-architecture-ipc--security)
7. [CSS Token System & State Management](#7-css-token-system--state-management)
8. [Core Domain & Processing Engine](#8-core-domain--processing-engine)
9. [Developer & Agent Notes](#9-developer--agent-notes)

---

## 1. Installation & Setup (Linux & Windows)

### Prerequisites
- **Node.js**: v22.x LTS or newer (`node -v`) and **npm** (`npm -v`).
- **Python 3.10+**: Required if running third-party `python-spec` sidecar plugins (`python3 --version`).
- **Git** (optional for cloning) and a **Gemini API Key** from Google AI Studio if using the AI tools (`Detect Regions`, `Prompt Workflow`, `Optimize SVG`).

### Environment Variables
Create a `.env` file in the repository root (based on `.env.example`):

```env
GEMINI_API_KEY="your-gemini-api-key"
APP_URL="http://localhost:3000"
```

> **Security Note:** `GEMINI_API_KEY` is read strictly on the server (`server.ts`) or in the Electron Main process (`electron/main/aiService.ts`). Never prefix it with `VITE_` or expose it to renderer code.

---

### Setup on Linux (Ubuntu / Debian / Fedora / Arch)

1. **Install system prerequisites** (Ubuntu/Debian example):
   ```bash
   sudo apt update
   sudo apt install -y nodejs npm python3 python3-pip python3-venv
   ```
   *(If launching Electron natively on Linux, ensure Chromium desktop libraries are installed: `libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2`.)*

2. **Install Node dependencies**:
   ```bash
   npm install
   ```

3. **Run in Web / Express Preview Mode** (serves Vite + Gemini `/api/ai/*` on port `3000`):
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

4. **Run as a Native Electron Desktop App**:
   Install `electron` locally (kept out of default cloud sandbox installs to avoid ~100 MB postinstall downloads), build both bundles, and launch:
   ```bash
   npm install -D electron electron-builder
   npm run build
   npm run build:electron
   npx electron .
   ```

   To run Electron against the live Vite dev server (fast reload):
   ```bash
   # Terminal 1
   npx vite --port 3000

   # Terminal 2
   npm run build:electron
   VITE_DEV_SERVER_URL=http://localhost:3000 npx electron .
   ```

---

### Setup on Windows (Windows 10 / 11 PowerShell)

1. **Install prerequisites**:
   - Install **Node.js 22 LTS** from `https://nodejs.org` (or `winget install OpenJS.NodeJS.LTS`).
   - Install **Python 3.11+** from `https://python.org` (check **"Add python.exe to PATH"**).
   - **Important for Python plugins on Windows**: `electron/main/pluginHost.ts` spawns the command `python3`. Verify `python3 --version` works in PowerShell. If only `python` exists, either enable the Windows App Execution Alias for `python3` or copy/symlink `python.exe` to `python3.exe` inside your Python installation folder.

2. **Install dependencies**:
   ```powershell
   npm install
   ```

3. **Create `.env`**:
   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

4. **Run in Web / Express Preview Mode**:
   ```powershell
   npm run dev
   ```
   Open `http://localhost:3000`.

5. **Run as a Native Electron Desktop App**:
   ```powershell
   npm install -D electron electron-builder
   npm run build
   npm run build:electron
   npx electron .
   ```

   To run Electron against the live Vite dev server in PowerShell:
   ```powershell
   # Terminal 1
   npx vite --port 3000

   # Terminal 2
   npm run build:electron
   $env:VITE_DEV_SERVER_URL="http://localhost:3000"
   npx electron .
   ```

### NPM Scripts Reference
| Command | Action | Notes |
| --- | --- | --- |
| `npm run dev` | `tsx server.ts` | Starts Express + Vite middleware on port `3000`. |
| `npm run build` | `vite build` | Bundles React renderer into `dist/` and copies `src/assets`. |
| `npm run build:electron` | `tsc -p electron/tsconfig.json` | Compiles Electron Main, Preload, and IPC contracts into `dist-electron/`. |
| `npm run lint` | `tsc --noEmit && tsc -p electron/tsconfig.json --noEmit` | Type-checks both renderer and Electron projects. |
| `npm start` | `node server.ts` | Production Express server (`NODE_ENV=production`). |
| `npm run clean` | `rm -rf dist dist-electron server.js` | Cleans build artifacts (on Windows PowerShell: `Remove-Item -Recurse -Force dist, dist-electron`). |

---

## 2. Debugging Guide

### 2.1 Type-Checking Both Compilation Targets
VectorForge uses two separate TypeScript configs:
- `tsconfig.json` (`bundler` resolution for React/Vite renderer + `server.ts`)
- `electron/tsconfig.json` (`NodeNext` resolution emitting `.js` into `dist-electron/`)

Run both checks together:
```bash
npm run lint
```

### 2.2 Debugging the Renderer & Web Preview (`server.ts`)
- Open Browser DevTools (`F12` / `Ctrl+Shift+I` on Linux/Windows, `Cmd+Opt+I` on macOS).
- Inspect Zustand stores live by temporarily logging or attaching `useProjectStore.getState()` / `useWorkspaceStore.getState()` / `usePluginStore.getState()`.
- Check `/api/health` (`http://localhost:3000/api/health`) to verify `hasGeminiKey: true` and Express availability.
- Watch the terminal running `npm run dev` for `[/api/ai/*]` server errors.

### 2.3 Debugging Electron Main Process & Preload IPC
1. Build Electron sources first:
   ```bash
   npm run build:electron
   ```
2. Start Electron with the Node inspector attached to the Main process:
   ```bash
   npx electron --inspect=5858 .
   ```
   Open `chrome://inspect` in Chrome/Edge and click **inspect** under `electron` to set breakpoints inside `electron/main/ipcHandlers.ts`, `aiService.ts`, or `pluginHost.ts`.
3. To open Chromium DevTools automatically inside the Electron window during development, add `win.webContents.openDevTools({ mode: "detach" });` inside `electron/main/windowManager.ts`.
4. **VS Code `.vscode/launch.json` example** (attach Main + Renderer):
   ```json
   {
     "version": "0.2.0",
     "configurations": [
       {
         "name": "Debug Electron Main",
         "type": "node",
         "request": "launch",
         "runtimeExecutable": "${workspaceFolder}/node_modules/.bin/electron",
         "runtimeArgs": ["."],
         "preLaunchTask": "npm: build:electron",
         "outFiles": ["${workspaceFolder}/dist-electron/**/*.js"],
         "env": { "VITE_DEV_SERVER_URL": "http://localhost:3000" }
       }
     ]
   }
   ```

### 2.4 Debugging Web Workers (`processingWorker.ts`)
- In Chrome/Electron DevTools → **Sources** → **Threads**, select the dedicated worker thread to inspect breakpoints inside `src/renderer/features/raster/workers/processingWorker.ts`.

### 2.5 Debugging Python Plugins Directly (CLI Smoke Test)
Because `electron/main/pluginHost.ts` communicates over `stdin`/`stdout` JSON, you can test any Python plugin outside Electron before launching the app:

- **Linux**:
  ```bash
  echo '{"inputs":{"vector":{"width":512,"height":512,"paths":[]}},"params":{"padding":12}}' \
    | python3 ~/.vectorforge/plugins/acme.py_clean_paths/node.py
  ```
- **Windows (PowerShell)**:
  ```powershell
  '{"inputs":{"vector":{"width":512,"height":512,"paths":[]}},"params":{"padding":12}}' | `
    python3 "$env:USERPROFILE\.vectorforge\plugins\acme.py_clean_paths\node.py"
  ```
Verify it exits with status `0` and prints valid single-JSON-object output to `stdout` (write any debug logs to `sys.stderr`, never `print()` to `stdout`).

---

## 3. How to Add New Python Components (Plugins)

VectorForge treats Python components as first-class graph nodes executed by `electron/main/pluginHost.ts` when running in Electron Desktop mode.

### 3.1 Plugin Directory Layout
Plugins are discovered automatically on startup from the user's home plugins folder:
- **Linux**: `~/.vectorforge/plugins/<plugin-id>/`
- **Windows**: `%USERPROFILE%\.vectorforge\plugins\<plugin-id>\`

> **Critical Naming Rule**: The folder name **must exactly match** the sanitized `id` field in `plugin.vforge.json` (allowed characters: `a-z`, `A-Z`, `0-9`, `.`, `_`, `-`). `pluginHost.ts` resolves `path.resolve(pluginsDir, safePluginId, entrypoint)` and blocks any path traversal outside the plugins directory.

Example folder layout:
```text
~/.vectorforge/plugins/acme.py_path_cleaner/
├── plugin.vforge.json
└── node.py
```

### 3.2 Manifest Schema (`plugin.vforge.json`)
`usePluginStore` validates `sdkVersion` against `CORE_SDK_VERSION = "1.2.0"` (major version `1` required). Any parameters defined in `parameters[]` automatically generate UI sliders, numbers, dropdowns, checkboxes, color pickers, or text inputs inside the right-hand **Properties Panel**.

```json
{
  "id": "acme.py_path_cleaner",
  "name": "Python Path Cleaner",
  "description": "Filters small vector paths and normalizes stroke widths using Python.",
  "author": "Your Name",
  "category": "Vector",
  "version": "1.0.0",
  "sdkVersion": "1.2.0",
  "runtime": "python-spec",
  "entrypoint": "node.py",
  "inputs": [
    { "id": "vector", "name": "VectorDocument", "dataType": "VectorDocument" }
  ],
  "outputs": [
    { "id": "vector", "name": "VectorDocument", "dataType": "VectorDocument" }
  ],
  "parameters": [
    {
      "key": "minArea",
      "label": "Min Path Area",
      "type": "slider",
      "min": 0,
      "max": 500,
      "step": 5,
      "defaultValue": 40
    },
    {
      "key": "forceStrokeWidth",
      "label": "Stroke Width (px)",
      "type": "number",
      "min": 0.5,
      "max": 10,
      "step": 0.5,
      "defaultValue": 1.5
    }
  ]
}
```

### 3.3 Python Stdin/Stdout JSON Contract (`node.py`)
When a graph executes a `"python-spec"` node (`src/renderer/features/graph/engine/graphExecutor.ts`), Electron spawns `python3 <entrypoint>` with a **15-second timeout** and pipes:
- **`stdin`**: `{"inputs": {"vector": <VectorDocumentData | null>}, "params": {<key>: <value>}}`
- **`stdout`**: JSON object keyed by the plugin's declared output port IDs (e.g., `{"vector": <VectorDocumentData>}`).
- **`stderr`**: Any diagnostic errors (surfaced on the graph node card if exit code != `0`).

Example `node.py`:
```python
import json
import sys


def main():
    try:
        payload = json.load(sys.stdin)
    except Exception as exc:
        sys.stderr.write(f"Invalid JSON input: {exc}\n")
        sys.exit(1)

    inputs = payload.get("inputs") or {}
    params = payload.get("params") or {}
    doc = inputs.get("vector")

    if not doc:
        print(json.dumps({}))
        return

    min_area = float(params.get("minArea", 40))
    stroke_width = float(params.get("forceStrokeWidth", 1.5))

    kept_paths = []
    total_anchors = 0
    for path in doc.get("paths", []):
        if float(path.get("area", 0)) >= min_area:
            updated = dict(path)
            updated["strokeWidth"] = stroke_width
            kept_paths.append(updated)
            total_anchors += len(updated.get("points", []))

    doc["paths"] = kept_paths
    doc["totalAnchors"] = total_anchors

    # Write ONLY the final JSON result to stdout
    print(json.dumps({"vector": doc}))


if __name__ == "__main__":
    main()
```

### 3.4 Using & Extending Python Components
1. Place `plugin.vforge.json` and `node.py` in `~/.vectorforge/plugins/acme.py_path_cleaner/` (or `%USERPROFILE%\.vectorforge\plugins\acme.py_path_cleaner\` on Windows).
2. Launch VectorForge in Electron (`npx electron .`). `usePluginStore.discoverDesktopPlugins()` loads the manifest at startup.
3. Open **Plugins** in the top bar to confirm it is **Enabled** and **Compatible**.
4. In the bottom **Node Graph**, click **+ Add Node**, pick **Python Path Cleaner**, wire a `VectorDocument` cable into its input socket, and wire its output socket to **Export** (or downstream vector nodes).

> **Note on Raster Inputs & Built-in Python Packages**: If your Python script needs `numpy`, `opencv-python`, `shapely`, or `svgpathtools`, install them into the `python3` environment (or point `pluginHost.ts` at a dedicated virtualenv Python binary). To also pass `RasterImage` buffers to Python plugins, serialize `inImg` via `imageDataToDataUrl(inImg)` inside the `python-spec` branch in `src/renderer/features/graph/engine/graphExecutor.ts`.

---

## 4. User Functionalities & Studio Guide

### 4.1 Top Bar & Project Management (`TopBar`)
- **Application Menu**:
  - **File → New** (`Ctrl+N`): Creates a clean blank `720×480` studio project ready for importing artwork or subdividing.
  - **File → Close** (`Ctrl+W`): Closes the Electron desktop window (or resets the active workspace in browser preview mode).
  - **Help → About** (`F1`): Opens the **About VectorForge** modal showing version, active runtime (`Electron Desktop` vs `Web Preview`), OS platform, and local plugins path.
- **Sample Projects**: Switch instantly between bundled demo workspaces (`Knight & Castle Scene` and `Summit Dynamics Emblem`).
- **Import Image**: Load any PNG/JPG/WebP/SVG raster artwork as a new root `ImageNode`.
- **Open / Save `.vforge`**: Persist or restore complete projects (image hierarchy, vector paths, per-node processing graphs, operation history, and export settings). Uses native OS file dialogs in Electron and file upload/download in web browsers.
- **Light / Dark Theme Switcher**: Toggle VS Code-inspired Dark and Light studio themes (`data-theme="dark" | "light"`).
- **Plugins & Architecture Modals**: Manage/author plugins or browse the 23-part internal engineering specification (with Markdown export).
- **Export SVG**: Export the composed or active region vector artwork as a clean `<svg>` file tailored to your selected fabrication target.

### 4.2 Left Panel: Project Explorer (`ProjectExplorer`)
- **Image Tree**:
  - View the hierarchical decomposition of regions (`Original Image` → child regions → nested sub-regions).
  - Double-click any node to rename it inline.
  - Toggle visibility (`Eye`), expand/collapse subtrees, or spawn quick inset child regions.
  - **Merge Into Parent**: Fold a child node's work back into its parent and record the action in history.
- **Vector Tree**:
  - Inspect linked vector nodes 1:1 alongside raster regions, view path/anchor counts, and toggle **Raster Link Lock** (`linkedToRaster`).
- **View Scope**: Switch between `Region` (isolated selected node), `Subtree` (selected node + descendants), and `All` (full composition).

### 4.3 Center Viewport: Studio Canvas (`StudioCanvas`)
- **4 Viewport Modes**:
  - `Raster`: Live processed raster preview after graph execution.
  - `Vector`: Clean traced vector paths.
  - `Overlay`: Semi-transparent raster underlay (`35%`) + crisp vector overlay (`88%`) for visual fidelity checks.
  - `Composite`: Full composed scene across visible tree nodes.
- **4 Interactive Tools**:
  - **Pan / Select**: Mouse-wheel zoom (`0.25x`–`5x`), drag-pan, reset view, and click regions.
  - **Subdivide Crop**: Draw a marquee rectangle directly on the canvas to carve out a new child `ImageNode` + linked `VectorNode`.
  - **Bezier Nodes**: Click any vector path to reveal cubic Bézier anchors and tangent handles (`inHandle` / `outHandle`); drag points/handles to reshape geometry or delete individual anchors. Manual edits automatically protect the vector node from being overwritten on the next raster re-run until re-linked.
  - **Magic Wand**: Click any pixel to generate a flood-fill `SelectionMask` node (`seedX`, `seedY`, `tolerance`) and preview coverage bounds.

### 4.4 Right Panel: Inspector & AI Tools (`PropertiesPanel`)
- **Params**: Dynamic inspector controls generated from the selected Processing Graph node's parameter schema + a **32-bin RGB & Luminance Histogram** and per-node execution duration.
- **Vector & Export**:
  - Quick-switch vectorisation algorithms: **Outline**, **Centreline**, **Polygon**, **Blueprint**, and **Map**.
  - Fabrication target profiles: **Web**, **Laser Cutting**, **CNC**, **Embroidery**, **Game Assets**, and **General**.
  - Toggle **Hairline / Stroke Only** mode, inspect or toggle individual vector paths, and export the active region's SVG.
- **Gemini AI Tools** (requires `GEMINI_API_KEY`):
  - **Detect Regions**: Analyzes the active image region with `gemini-4-hydrogen` and spawns named, bounding-boxed child nodes with recommended tracing methods.
  - **Prompt Workflow**: Natural-language workflow assistant (e.g., *"Prepare crisp single-line paths for laser cutting and separate the emblem badge"*). Updates graph parameters, inserts/disables nodes, sets export profiles, and proposes sub-regions.
  - **Optimize SVG**: Recommends ideal `simplifyTolerance`, `minPathArea`, `smoothIterations`, `strokeOnly`, and color count for the chosen fabrication profile.
- **History & Meta**: Displays normalized bounding coordinates, tags, detected category, and timestamped `OperationHistoryEntry[]` audit logs.

### 4.5 Bottom Panel: Processing Graph (`NodeGraphWorkspace`)
- **Typed ComfyUI-Style DAG**: Color-coded input/output sockets across 10 typed ports (`RasterImage`, `VectorDocument`, `VectorPath`, `SelectionMask`, `ProjectNode`, `Metadata`, `Text`, `Prompt`, `AIResult`, `File`).
- **Interactive Graph Editing**:
  - Pan the graph canvas and drag node cards freely.
  - Drag from an output socket to any type-compatible input socket to connect cubic Bézier cables (replacing any prior wire on that input port); click any cable to disconnect it.
  - **Bypass / Disable**, **Duplicate**, or **Delete** individual nodes non-destructively.
  - **+ Add Node**: Insert any built-in, custom JavaScript, or Python plugin node.
- **Live JS Plugin Authoring (`PluginManagerModal`)**: Write custom `function process(inputs, params)` JavaScript pixel/vector filters directly in the UI and hot-register them into the Node Graph palette immediately.

---

## 5. Repository Structure

```text
/
├── index.html                                # Electron-ready CSP HTML mounting /src/renderer/main.tsx
├── package.json                              # Minimal runtime deps (React, Zustand, Lucide, Express, @google/genai)
├── tsconfig.json                             # Renderer TS config with @/*, @renderer/*, @features/*, @stores/* aliases
├── vite.config.ts                            # Vite 8 + CSS Modules (camelCaseOnly) + relative base ('./')
├── server.ts                                 # Express fallback server & /api/ai/* gateway for web preview
├── electron/
│   ├── tsconfig.json                         # NodeNext compilation target for Electron Main & Preload
│   ├── types/electron.d.ts                   # Ambient Electron type declarations
│   ├── shared/
│   │   └── ipcChannels.ts                    # Typed IPC channel names & VectorForgeDesktopAPI interface
│   ├── preload/
│   │   └── index.ts                          # contextBridge exposing window.vectorforge
│   └── main/
│       ├── index.ts                          # App lifecycle bootstrapping
│       ├── windowManager.ts                  # Sandboxed BrowserWindow creation & external URL guard
│       ├── ipcHandlers.ts                    # Sender-frame verified ipcMain handlers (dialogs, AI, plugins)
│       ├── aiService.ts                      # Main-process Gemini Interactions API client (gemini-4-hydrogen)
│       └── pluginHost.ts                     # ~/.vectorforge/plugins scanner & isolated Python subprocess runner
└── src/
    ├── assets/images/                        # Bundled sample artwork JPEGs
    └── renderer/
        ├── main.tsx                          # React 19 entry point
        ├── App.tsx & App.module.css          # 4-panel desktop studio shell
        ├── styles/
        │   ├── variables.css                 # VS Code-inspired spacing, font, radius, elevation tokens
        │   ├── global.css                    # Reset, scrollbars, base input/button defaults
        │   └── themes/
        │       ├── dark.css                  # [data-theme="dark"] palette tokens
        │       └── light.css                 # [data-theme="light"] palette tokens
        ├── stores/
        │   ├── useProjectStore.ts            # Persistent VForgeProject state, tree/graph/vector mutations
        │   ├── useWorkspaceStore.ts          # High-frequency canvas pan/zoom, active tool, theme, execution cache
        │   └── usePluginStore.ts             # Built-in, disk-discovered, and custom JS plugin registry
        ├── shared/
        │   ├── types/vectorforge.ts          # Canonical domain types & DATA_TYPE_COLORS
        │   ├── lib/platformBridge.ts         # Unified bridge routing to window.vectorforge OR web APIs
        │   └── components/Button/            # Shared CSS-Module Button primitive
        ├── data/
        │   └── defaultProject.ts             # Sample projects & standard 7-node DAG factory
        └── features/
            ├── project/                      # TopBar, ProjectExplorer, projectPersistence
            ├── canvas/                       # StudioCanvas (Raster/Vector/Overlay/Composite + Bezier editor)
            ├── raster/                       # rasterFilters.ts + processingWorker.ts (Web Worker)
            ├── vector/                       # bezierMath.ts, vectorisation.ts, svgSerializer.ts
            ├── graph/                        # NodeGraphWorkspace + graphExecutor.ts
            ├── plugins/                      # PluginManagerModal + pluginRegistry.ts
            ├── ai/                           # PropertiesPanel + aiClient.ts
            └── architecture/                 # ArchitectureModal + architectureDocs.ts
```

---

## 6. Electron Architecture, IPC & Security

- **Process Isolation**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
- **Origin Validation**: `ipcHandlers.ts` inspects `event.senderFrame.url` on every `ipcMain.handle` call, permitting only `file://` bundles or localhost dev URLs.
- **Navigation Guards**: `windowManager.ts` cancels unexpected navigations and opens only `https://` external URLs via `shell.openExternal`.
- **Dual Runtime Bridge (`src/renderer/shared/lib/platformBridge.ts`)**:
  - **In Electron**: Routes file dialogs (`dialog:*`), Gemini AI requests (`ai:*`), and local plugin scanning/Python execution (`plugins:*`) through `window.vectorforge`.
  - **In Web Preview**: Falls back transparently to browser `<input type="file">` / Blob downloads and `/api/ai/*` Express endpoints.

---

## 7. CSS Token System & State Management

### 7.1 CSS Modules & Themes (Zero Tailwind)
- `src/renderer/styles/variables.css`: Typography (`Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`), spacing scale, border radii, z-index layers.
- `src/renderer/styles/themes/dark.css` & `light.css`: Semantic surface, text, border, and accent tokens toggled via `document.documentElement.dataset.theme`.
- Every component owns a scoped `*.module.css` file compiled with `localsConvention: 'camelCaseOnly'`.

### 7.2 Zustand Stores
1. **`useProjectStore`**: Canonical serializable `VForgeProject`, Image Tree & Vector Tree mutations, Processing Graph edits, and `.vforge` persistence (`localStorage` auto-save in browser; native dialogs in Electron).
2. **`useWorkspaceStore`**: Ephemeral high-frequency UI state (canvas tool, view mode, theme mode, selected graph node, zoom/pan, and `executionSnapshots`).
3. **`usePluginStore`**: Built-in, `~/.vectorforge/plugins` IPC-discovered, and runtime JavaScript plugins.

---

## 8. Core Domain & Processing Engine

1. **Image Tree (`imageNodes`)**: Recursive spatial hierarchy starting at `rootImageNodeId`. Child nodes store normalized `[0..1]` root-relative bounding boxes (`NormalizedRect`) and cropped `sourceImageUrl` buffers.
2. **Vector Tree (`vectorNodes`)**: Synchronized 1:1 with `imageNodes`. When `linkedToRaster === true`, graph re-execution updates `vectorNode.document`; manual Bézier edits flip `linkedToRaster = false` to preserve hand-tuned curves.
3. **Processing Graph (`imageNode.graph`)**: Topological Kahn's algorithm execution (`graphExecutor.ts`) across raster filters (`rasterFilters.ts` + Web Worker `processingWorker.ts`), vectorisation (`outline`, `centreline`, `polygon`, `blueprint`, `map` in `vectorisation.ts`), and post-trace operators (`simplify`, `smooth`, `cleanup`, `offset`, `svgSerializer.ts`).

---

## 9. Developer & Agent Notes

- **Sample Image Assets**: Sample images reside in `src/assets/images/*.jpg` and are referenced as `/src/assets/images/...` URLs. Keep the `copy-unbundled-src-assets` plugin in `vite.config.ts` so production `dist/` builds include them.
- **Circular Store Imports**: `useProjectStore.ts` reads `usePluginStore.getState()` and `useWorkspaceStore.getState()` inside action bodies rather than top-level subscriptions to avoid circular module initialization.
- **Electron Type Declarations**: `electron/types/electron.d.ts` provides typed Electron APIs so `npm run lint` and `npm run build:electron` pass even when the ~100 MB `electron` binary has not yet been installed in CI/sandbox environments.
