import { GoogleGenAI } from "@google/genai";
function getAiClient() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not configured in the environment.");
    }
    return new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
}
function parseDataUrl(dataUrl) {
    const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
    if (!match)
        return null;
    return { mimeType: match[1], data: match[2] };
}
export async function detectRegionsWithGemini(req) {
    const parsed = parseDataUrl(req.imageDataUrl);
    if (!parsed) {
        throw new Error("Invalid base64 image data URL.");
    }
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        store: false,
        system_instruction: "You are an expert computer vision and vector graphics decomposition engine for VectorForge. " +
            "Analyze the provided image region and propose clean, logically nested rectangular child regions " +
            "that decompose the artwork into semantically meaningful editable objects or layers. " +
            "All bounding boxes MUST use normalized coordinates [0..1] relative to the supplied image: x, y, width, height.",
        input: [
            { type: "image", mime_type: parsed.mimeType, data: parsed.data },
            {
                type: "text",
                text: `Parent region name: "${req.parentName || "Root Artwork"}". ` +
                    `Existing child regions: ${JSON.stringify(req.existingChildren || [])}. ` +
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
    return JSON.parse(interaction.output_text || "{}");
}
export async function runPromptWorkflowWithGemini(req) {
    const ai = getAiClient();
    const inputBlocks = [];
    if (req.imageDataUrl) {
        const parsed = parseDataUrl(req.imageDataUrl);
        if (parsed) {
            inputBlocks.push({ type: "image", mime_type: parsed.mimeType, data: parsed.data });
        }
    }
    inputBlocks.push({
        type: "text",
        text: `User Request: "${req.prompt}"\n` +
            `Active Region Node: "${req.activeNodeName || "Original Image"}"\n` +
            `Current Image Tree:\n${req.treeSummary || "Root"}\n` +
            `Current Processing Graph Nodes: ${JSON.stringify(req.currentGraphNodes || [])}\n\n` +
            "Available pluginIds: raster.contrast, raster.denoise, raster.quantize, raster.threshold, raster.edge_detect, raster.bg_remove, vector.trace_svg, vector.simplify, vector.smooth, vector.cleanup.",
    });
    const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        store: false,
        system_instruction: "You are the embedded AI workflow architect inside VectorForge. " +
            "Translate creative and manufacturing requests into concrete VectorForge graph parameter adjustments, region decompositions, and export profiles.",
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
                    exportGuidelines: { type: "array", items: { type: "string" } },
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
    return JSON.parse(interaction.output_text || "{}");
}
export async function optimizeSvgWithGemini(req) {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        store: false,
        system_instruction: "You are a vector graphics production specialist optimizing traced SVG paths for Web, CNC, Laser Cutting, Embroidery, or Game Assets.",
        input: `Region: "${req.regionName || "Artwork"}"\n` +
            `Current Path Count: ${req.pathCount ?? 0}\n` +
            `Total Bezier Anchors: ${req.totalAnchors ?? 0}\n` +
            `Target Medium: ${req.targetProfile || "Web"}\n` +
            `Palette Colors: ${JSON.stringify(req.sampleColors || [])}\n`,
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
                    checklist: { type: "array", items: { type: "string" } },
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
    return JSON.parse(interaction.output_text || "{}");
}
