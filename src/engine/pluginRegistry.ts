import type { DataType, PluginManifest } from "../types/vectorforge";

export const CORE_SDK_VERSION = "1.2.0";

export const BUILTIN_PLUGINS: PluginManifest[] = [
  // ================= RASTER NODES =================
  {
    id: "raster.input",
    name: "Region Raster Input",
    description: "Provides the non-destructive cropped raster buffer for this Image Tree node.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.2.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [],
    enabled: true,
    compatible: true,
  },
  {
    id: "raster.contrast",
    name: "Contrast & Brightness",
    description: "Non-destructive tonal contrast and exposure offset prior to tracing.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.2.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "contrast", label: "Contrast", type: "slider", defaultValue: 18, min: -100, max: 100, step: 1 },
      { key: "brightness", label: "Brightness", type: "slider", defaultValue: 4, min: -100, max: 100, step: 1 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "raster.levels",
    name: "Levels & Gamma",
    description: "Adjusts black point, white point, and midtone gamma curve.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.1.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "blackPoint", label: "Black Point", type: "slider", defaultValue: 8, min: 0, max: 120, step: 1 },
      { key: "whitePoint", label: "White Point", type: "slider", defaultValue: 245, min: 135, max: 255, step: 1 },
      { key: "gamma", label: "Gamma", type: "slider", defaultValue: 1.0, min: 0.3, max: 2.5, step: 0.05 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "raster.sharpen",
    name: "Unsharp Sharpen",
    description: "Crispens ink boundaries and fine details for cleaner contour extraction.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.0.4",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "amount", label: "Sharpen Amount", type: "slider", defaultValue: 0.6, min: 0, max: 2.5, step: 0.1 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "raster.blur",
    name: "Gaussian Blur",
    description: "Softens high-frequency texture noise before quantization.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.0.2",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "radius", label: "Blur Radius", type: "slider", defaultValue: 1, min: 0, max: 5, step: 1 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "raster.denoise",
    name: "Edge-Preserving Denoise",
    description: "Removes JPEG artifacts and paper grain while preserving ink silhouettes.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.2.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "strength", label: "Denoise Strength", type: "slider", defaultValue: 1.5, min: 0, max: 5, step: 0.25 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "raster.quantize",
    name: "Color Quantization",
    description: "K-Means palette reduction into flat vector-ready color regions.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.2.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "colors", label: "Palette Colors", type: "slider", defaultValue: 6, min: 2, max: 16, step: 1 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "raster.threshold",
    name: "Luminance Threshold",
    description: "Binarizes raster region into pure black & white masks for crisp silhouettes.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.1.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "threshold", label: "Cutoff", type: "slider", defaultValue: 128, min: 10, max: 245, step: 1 },
      { key: "invert", label: "Invert Mask", type: "boolean", defaultValue: false },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "raster.edge_detect",
    name: "Sobel Edge Detection",
    description: "Extracts directional gradient edges for blueprint and wireframe vectorisation.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.1.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "sensitivity", label: "Edge Gain", type: "slider", defaultValue: 1.2, min: 0.2, max: 3.0, step: 0.1 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "raster.bg_remove",
    name: "Background Removal",
    description: "Corner-sampled chroma/luminance keying to isolate foreground subjects.",
    author: "VectorForge Core",
    category: "Raster",
    version: "1.0.5",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "tolerance", label: "Key Tolerance", type: "slider", defaultValue: 34, min: 5, max: 120, step: 1 },
    ],
    enabled: true,
    compatible: true,
  },

  // ================= VECTOR NODES =================
  {
    id: "vector.trace_svg",
    name: "Trace SVG",
    description: "Converts processed raster data into linked cubic Bezier vector paths.",
    author: "VectorForge Core",
    category: "Vector",
    version: "1.2.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    parameters: [
      {
        key: "method",
        label: "Tracing Method",
        type: "select",
        defaultValue: "outline",
        options: [
          { label: "Outline Tracing", value: "outline" },
          { label: "Centreline Tracing", value: "centreline" },
          { label: "Polygon Tracing", value: "polygon" },
          { label: "Blueprint Tracing", value: "blueprint" },
          { label: "Map Tracing", value: "map" },
        ],
      },
      { key: "detail", label: "Trace Detail", type: "slider", defaultValue: 6, min: 1, max: 10, step: 1 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "vector.simplify",
    name: "Bezier Simplify",
    description: "Reduces anchor count with Ramer-Douglas-Peucker tolerance while preserving curves.",
    author: "VectorForge Core",
    category: "Vector",
    version: "1.2.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    outputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    parameters: [
      { key: "tolerance", label: "RDP Tolerance", type: "slider", defaultValue: 2.0, min: 0.2, max: 12.0, step: 0.2 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "vector.smooth",
    name: "Curve Smoothing",
    description: "Applies Chaikin corner subdivision and Bezier tangent relaxation.",
    author: "VectorForge Core",
    category: "Vector",
    version: "1.1.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    outputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    parameters: [
      { key: "iterations", label: "Subdivisions", type: "slider", defaultValue: 1, min: 0, max: 3, step: 1 },
      { key: "tension", label: "Handle Tension", type: "slider", defaultValue: 0.5, min: 0.1, max: 0.85, step: 0.05 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "vector.cleanup",
    name: "Remove Tiny Paths",
    description: "Prunes micro-artifacts below minimum area threshold for clean CNC/Web output.",
    author: "VectorForge Core",
    category: "Vector",
    version: "1.1.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    outputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    parameters: [
      { key: "minArea", label: "Min Area (px²)", type: "slider", defaultValue: 45, min: 0, max: 500, step: 5 },
    ],
    enabled: true,
    compatible: true,
  },
  {
    id: "vector.offset",
    name: "Path Offset",
    description: "Expands or contracts path contours outward/inward (kerf compensation).",
    author: "VectorForge Core",
    category: "Vector",
    version: "1.0.2",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    outputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    parameters: [
      { key: "offsetPx", label: "Offset (px)", type: "slider", defaultValue: 0, min: -12, max: 12, step: 0.5 },
    ],
    enabled: true,
    compatible: true,
  },

  // ================= SELECTION NODES =================
  {
    id: "selection.magic_wand",
    name: "Magic Wand Mask",
    description: "Flood-fills a SelectionMask from normalized seed coordinates.",
    author: "VectorForge Core",
    category: "Selection",
    version: "1.0.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "mask", name: "SelectionMask", dataType: "SelectionMask" }],
    parameters: [
      { key: "seedX", label: "Seed X (0..1)", type: "slider", defaultValue: 0.5, min: 0, max: 1, step: 0.02 },
      { key: "seedY", label: "Seed Y (0..1)", type: "slider", defaultValue: 0.5, min: 0, max: 1, step: 0.02 },
      { key: "tolerance", label: "Tolerance", type: "slider", defaultValue: 28, min: 4, max: 100, step: 2 },
    ],
    enabled: true,
    compatible: true,
  },

  // ================= UTILITY & EXPORT NODES =================
  {
    id: "utility.export",
    name: "Vector Tree Output",
    description: "Synchronizes the final VectorDocument into the linked Vector Tree node.",
    author: "VectorForge Core",
    category: "Utility",
    version: "1.2.0",
    sdkVersion: "1.2.0",
    runtime: "builtin",
    inputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    outputs: [{ id: "file", name: "File", dataType: "File" }],
    parameters: [
      {
        key: "target",
        label: "Output Profile",
        type: "select",
        defaultValue: "Web",
        options: [
          { label: "Web SVG", value: "Web" },
          { label: "Laser Cutting", value: "Laser Cutting" },
          { label: "CNC Router", value: "CNC" },
          { label: "Embroidery", value: "Embroidery" },
          { label: "Game Assets", value: "Game Assets" },
        ],
      },
    ],
    enabled: true,
    compatible: true,
  },
  // ================= SAMPLE THIRD-PARTY COMMUNITY PLUGINS =================
  {
    id: "community.blueprint_tint",
    name: "Cyanotype Blueprint Tint",
    description: "Third-party JS plugin that maps luminance to architectural Prussian blue ink.",
    author: "StudioKestrel SDK",
    category: "Raster",
    version: "0.9.4",
    sdkVersion: "1.2.0",
    runtime: "javascript",
    inputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    outputs: [{ id: "image", name: "RasterImage", dataType: "RasterImage" }],
    parameters: [
      { key: "intensity", label: "Cobalt Depth", type: "slider", defaultValue: 0.85, min: 0.1, max: 1.0, step: 0.05 },
    ],
    enabled: true,
    compatible: true,
    customCode: `// VectorForge JS Plugin SDK v1.2
function process({ image }, params) {
  const out = new ImageData(image.width, image.height);
  const s = image.data, d = out.data;
  const k = Number(params.intensity ?? 0.85);
  for (let i = 0; i < s.length; i += 4) {
    const l = (0.299 * s[i] + 0.587 * s[i+1] + 0.114 * s[i+2]) / 255;
    d[i] = Math.round((1 - k) * s[i] + k * (15 + l * 185));
    d[i+1] = Math.round((1 - k) * s[i+1] + k * (38 + l * 205));
    d[i+2] = Math.round((1 - k) * s[i+2] + k * (95 + l * 160));
    d[i+3] = s[i+3];
  }
  return { image: out };
}`,
  },
  {
    id: "community.py_svg_packer",
    name: "Python Laser Nesting Pack",
    description: "Reference Python SDK manifest for CNC/Laser minimum bounding-box sheet nesting.",
    author: "FabLab Tools",
    category: "AI",
    version: "1.0.0",
    sdkVersion: "1.2.0",
    runtime: "python-spec",
    inputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    outputs: [{ id: "vector", name: "VectorDocument", dataType: "VectorDocument" }],
    parameters: [
      { key: "kerfMm", label: "Kerf Margin (mm)", type: "slider", defaultValue: 0.2, min: 0, max: 2, step: 0.05 },
    ],
    enabled: true,
    compatible: true,
    compatibilityNote: "Desktop Python Sidecar runtime spec (auto-passthrough in Web sandbox)",
  },
];

export function canConnectPorts(sourceType: DataType, targetType: DataType): boolean {
  return sourceType === targetType;
}

export function validatePluginCompatibility(manifest: PluginManifest): {
  compatible: boolean;
  reason?: string;
} {
  if (!manifest.id || !manifest.name || !manifest.version) {
    return { compatible: false, reason: "Missing required SDK fields (id, name, version)." };
  }
  const major = Number((manifest.sdkVersion || "1.0.0").split(".")[0]);
  if (Number.isNaN(major) || major !== 1) {
    return {
      compatible: false,
      reason: `SDK major version ${manifest.sdkVersion} is incompatible with VectorForge Core ${CORE_SDK_VERSION}.`,
    };
  }
  return { compatible: true };
}

export function executeCustomJsPlugin(
  manifest: PluginManifest,
  inputs: Record<string, unknown>,
  params: Record<string, number | string | boolean>
): Record<string, unknown> {
  if (!manifest.customCode) return inputs;
  const wrapped = `
    "use strict";
    ${manifest.customCode}
    if (typeof process !== "function") {
      throw new Error("Plugin must define function process(inputs, params)");
    }
    return process(inputs, params);
  `;
  const fn = new Function("inputs", "params", wrapped);
  return fn(inputs, params) as Record<string, unknown>;
}
