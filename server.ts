import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProd = process.env.NODE_ENV === "production";

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // 1. Hierarchical Region Detection & Decomposition
  app.post("/api/ai/detect-regions", async (req, res) => {
    try {
      const { imageDataUrl, parentName, existingChildren } = req.body as {
        imageDataUrl?: string;
        parentName?: string;
        existingChildren?: string[];
      };

      if (!imageDataUrl) {
        return res.status(400).json({ error: "imageDataUrl is required." });
      }
      const parsed = parseDataUrl(imageDataUrl);
      if (!parsed) {
        return res.status(400).json({ error: "Invalid base64 image data URL." });
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        store: false,
        system_instruction:
          "You are an expert computer vision and vector graphics decomposition engine for VectorForge. " +
          "Analyze the provided image region and propose clean, non-overlapping or logically nested rectangular child regions " +
          "that decompose the artwork into semantically meaningful editable objects or layers. " +
          "All bounding boxes MUST use normalized coordinates [0..1] relative to the supplied image: x, y, width, height.",
        input: [
          {
            type: "image",
            mime_type: parsed.mimeType,
            data: parsed.data,
          },
          {
            type: "text",
            text:
              `Parent region name: "${parentName || "Root Artwork"}". ` +
              `Existing child regions: ${JSON.stringify(existingChildren || [])}. ` +
              "Identify 3 to 6 distinct visual components inside this region, suggest the optimal vectorisation method " +
              "(outline, centreline, polygon, blueprint, or map), and suggest semantic names.",
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              strategySummary: { type: "string" },
              regions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    category: { type: "string" },
                    x: { type: "number" },
                    y: { type: "number" },
                    width: { type: "number" },
                    height: { type: "number" },
                    suggestedVectorMethod: {
                      type: "string",
                      enum: ["outline", "centreline", "polygon", "blueprint", "map"],
                    },
                    rationale: { type: "string" },
                  },
                  required: [
                    "name",
                    "category",
                    "x",
                    "y",
                    "width",
                    "height",
                    "suggestedVectorMethod",
                    "rationale",
                  ],
                },
              },
            },
            required: ["strategySummary", "regions"],
          },
        },
      });

      const payload = JSON.parse(interaction.output_text || "{}");
      res.json(payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI region detection failed";
      console.error("[/api/ai/detect-regions]", message);
      res.status(500).json({ error: message });
    }
  });

  // 2. Natural Language AI Workflow Assistant
  app.post("/api/ai/prompt-workflow", async (req, res) => {
    try {
      const { prompt, imageDataUrl, activeNodeName, treeSummary, currentGraphNodes } = req.body as {
        prompt?: string;
        imageDataUrl?: string;
        activeNodeName?: string;
        treeSummary?: string;
        currentGraphNodes?: Array<{ id: string; pluginId: string; label: string }>;
      };

      if (!prompt || !prompt.trim()) {
        return res.status(400).json({ error: "prompt is required." });
      }

      const ai = getAiClient();
      const inputBlocks: Array<
        | { type: "image"; mime_type: string; data: string }
        | { type: "text"; text: string }
      > = [];

      if (imageDataUrl) {
        const parsed = parseDataUrl(imageDataUrl);
        if (parsed) {
          inputBlocks.push({
            type: "image",
            mime_type: parsed.mimeType,
            data: parsed.data,
          });
        }
      }

      inputBlocks.push({
        type: "text",
        text:
          `User Request: "${prompt}"\n` +
          `Active Region Node: "${activeNodeName || "Original Image"}"\n` +
          `Current Image Tree:\n${treeSummary || "Root"}\n` +
          `Current Processing Graph Nodes: ${JSON.stringify(currentGraphNodes || [])}\n\n` +
          "Available pluginIds you can recommend inserting or configuring:\n" +
          "- raster.contrast (params: contrast [-100..100], brightness [-100..100])\n" +
          "- raster.denoise (params: strength [0..5])\n" +
          "- raster.quantize (params: colors [2..16])\n" +
          "- raster.threshold (params: threshold [0..255], invert [boolean])\n" +
          "- raster.edge_detect (params: sensitivity [0.2..3.0])\n" +
          "- raster.bg_remove (params: tolerance [5..120])\n" +
          "- vector.trace_svg (params: method ['outline'|'centreline'|'polygon'|'blueprint'|'map'], detail [1..10])\n" +
          "- vector.simplify (params: tolerance [0.5..12])\n" +
          "- vector.smooth (params: iterations [0..4], tension [0.1..0.8])\n" +
          "- vector.cleanup (params: minArea [0..500])\n" +
          "Return actionable structured updates: targetProfile, explanation, recommendedParams, optional newRegions (normalized 0..1 boxes if user asked to separate/decompose objects), and exportGuidelines.",
      });

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        store: false,
        system_instruction:
          "You are the embedded AI workflow architect inside VectorForge. " +
          "Translate creative and manufacturing requests (such as preparing for laser cutting, CNC, embroidery, game assets, clean SVG logos, or separating characters) " +
          "into concrete VectorForge graph parameter adjustments, region decompositions, and export profiles.",
        input: inputBlocks,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              explanation: { type: "string" },
              targetProfile: {
                type: "string",
                enum: ["Web", "CNC", "Laser Cutting", "Embroidery", "Game Assets", "General"],
              },
              vectorMethod: {
                type: "string",
                enum: ["outline", "centreline", "polygon", "blueprint", "map"],
              },
              graphAdjustments: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    pluginId: { type: "string" },
                    action: { type: "string", enum: ["configure", "add", "disable"] },
                    paramsJson: { type: "string" },
                    reason: { type: "string" },
                  },
                  required: ["pluginId", "action", "paramsJson", "reason"],
                },
              },
              suggestedRegions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    x: { type: "number" },
                    y: { type: "number" },
                    width: { type: "number" },
                    height: { type: "number" },
                  },
                  required: ["name", "x", "y", "width", "height"],
                },
              },
              exportGuidelines: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: [
              "explanation",
              "targetProfile",
              "vectorMethod",
              "graphAdjustments",
              "suggestedRegions",
              "exportGuidelines",
            ],
          },
        },
      });

      const payload = JSON.parse(interaction.output_text || "{}");
      res.json(payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI workflow prompt failed";
      console.error("[/api/ai/prompt-workflow]", message);
      res.status(500).json({ error: message });
    }
  });

  // 3. SVG Cleanup & Export Optimization
  app.post("/api/ai/optimize-svg", async (req, res) => {
    try {
      const { regionName, pathCount, totalAnchors, targetProfile, sampleColors } = req.body as {
        regionName?: string;
        pathCount?: number;
        totalAnchors?: number;
        targetProfile?: string;
        sampleColors?: string[];
      };

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        store: false,
        system_instruction:
          "You are a vector graphics production specialist optimizing traced SVG paths for Web, CNC, Laser Cutting, Embroidery, or Game Assets.",
        input:
          `Region: "${regionName || "Artwork"}"\n` +
          `Current Path Count: ${pathCount ?? 0}\n` +
          `Total Bezier Anchors: ${totalAnchors ?? 0}\n` +
          `Target Medium: ${targetProfile || "Web"}\n` +
          `Palette Colors: ${JSON.stringify(sampleColors || [])}\n` +
          "Provide exact numerical recommendations for simplifyTolerance, minPathArea, smoothIterations, suggestedLayerNames, and strokeOnly mode.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              simplifyTolerance: { type: "number" },
              minPathArea: { type: "number" },
              smoothIterations: { type: "integer" },
              strokeOnly: { type: "boolean" },
              recommendedColors: { type: "integer" },
              checklist: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: [
              "summary",
              "simplifyTolerance",
              "minPathArea",
              "smoothIterations",
              "strokeOnly",
              "recommendedColors",
              "checklist",
            ],
          },
        },
      });

      const payload = JSON.parse(interaction.output_text || "{}");
      res.json(payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI SVG optimization failed";
      console.error("[/api/ai/optimize-svg]", message);
      res.status(500).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`VectorForge server listening on http://localhost:${PORT}`);
  });
}

startServer();
