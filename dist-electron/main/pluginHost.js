import { app } from "electron";
import { spawn } from "child_process";
import fs from "fs/promises";
import path from "path";
export function getUserPluginsDirectory() {
    return path.join(app.getPath("home"), ".vectorforge", "plugins");
}
/**
 * Scans ~/.vectorforge/plugins for plugin.vforge.json manifests without
 * executing untrusted plugin code during discovery.
 */
export async function discoverDesktopPlugins() {
    const dir = getUserPluginsDirectory();
    try {
        await fs.mkdir(dir, { recursive: true });
        const entries = await fs.readdir(dir, { withFileTypes: true });
        const manifests = [];
        for (const entry of entries) {
            if (!entry.isDirectory())
                continue;
            const manifestPath = path.join(dir, entry.name, "plugin.vforge.json");
            try {
                const raw = await fs.readFile(manifestPath, "utf-8");
                const parsed = JSON.parse(raw);
                manifests.push({
                    ...parsed,
                    installPath: path.join(dir, entry.name),
                });
            }
            catch {
                // Skip folders missing a valid manifest
            }
        }
        return manifests;
    }
    catch {
        return [];
    }
}
/**
 * Isolated subprocess runner for Python sidecar plugins (OpenCV / Shapely / Potrace).
 * Enforces strict JSON stdin/stdout IPC and a hard execution timeout.
 */
export async function executePythonPluginSubprocess(req) {
    const pluginsDir = getUserPluginsDirectory();
    const safePluginId = req.pluginId.replace(/[^a-zA-Z0-9._-]/g, "");
    const scriptPath = path.resolve(pluginsDir, safePluginId, req.entrypoint);
    if (!scriptPath.startsWith(pluginsDir)) {
        throw new Error("Blocked plugin path traversal outside ~/.vectorforge/plugins");
    }
    return new Promise((resolve, reject) => {
        const child = spawn("python3", [scriptPath], {
            stdio: ["pipe", "pipe", "pipe"],
            timeout: 15000,
        });
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (chunk) => {
            stdout += chunk.toString("utf-8");
        });
        child.stderr.on("data", (chunk) => {
            stderr += chunk.toString("utf-8");
        });
        child.on("error", (err) => {
            reject(new Error(`Python plugin host failed to spawn: ${err.message}`));
        });
        child.on("close", (code) => {
            if (code !== 0) {
                reject(new Error(`Python plugin exited with code ${code}: ${stderr.trim()}`));
                return;
            }
            try {
                resolve(JSON.parse(stdout));
            }
            catch {
                reject(new Error("Python plugin returned invalid JSON payload."));
            }
        });
        child.stdin.write(JSON.stringify({ inputs: req.inputs, params: req.params }));
        child.stdin.end();
    });
}
