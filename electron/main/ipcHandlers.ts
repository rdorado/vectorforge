import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from "electron";
import fs from "fs/promises";
import path from "path";
import {
  IPC_CHANNELS,
  type DetectRegionsRequest,
  type OptimizeSvgRequest,
  type PromptWorkflowRequest,
  type PythonPluginRunRequest,
} from "../shared/ipcChannels.js";
import {
  detectRegionsWithGemini,
  optimizeSvgWithGemini,
  runPromptWorkflowWithGemini,
} from "./aiService.js";
import {
  discoverDesktopPlugins,
  executePythonPluginSubprocess,
  getUserPluginsDirectory,
} from "./pluginHost.js";

function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url || "";
  const isAllowed =
    url.startsWith("file://") ||
    url.startsWith("http://localhost:") ||
    url.startsWith("http://127.0.0.1:");
  if (!isAllowed) {
    throw new Error(`Untrusted IPC sender origin blocked: ${url}`);
  }
}

export function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, async (event) => {
    assertTrustedSender(event);
    return {
      version: "1.0.0",
      platform: process.platform,
      pluginsDir: getUserPluginsDirectory(),
    };
  });

  ipcMain.handle(IPC_CHANNELS.APP_CLOSE_WINDOW, async (event) => {
    assertTrustedSender(event);
    const win = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getAllWindows()[0];
    win?.close();
  });

  ipcMain.handle(IPC_CHANNELS.PROJECT_OPEN_DIALOG, async (event) => {
    assertTrustedSender(event);
    const win = BrowserWindow.getAllWindows()[0];
    const res = await dialog.showOpenDialog(win, {
      title: "Open VectorForge Project",
      filters: [{ name: "VectorForge Project", extensions: ["vforge", "json"] }],
      properties: ["openFile"],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    const content = await fs.readFile(filePath, "utf-8");
    return { fileName: path.basename(filePath), content };
  });

  ipcMain.handle(
    IPC_CHANNELS.PROJECT_SAVE_DIALOG,
    async (event, suggestedName: unknown, content: unknown) => {
      assertTrustedSender(event);
      const win = BrowserWindow.getAllWindows()[0];
      const res = await dialog.showSaveDialog(win, {
        title: "Save VectorForge Project",
        defaultPath: String(suggestedName || "project.vforge"),
        filters: [{ name: "VectorForge Project", extensions: ["vforge"] }],
      });
      if (res.canceled || !res.filePath) return null;
      await fs.writeFile(res.filePath, String(content), "utf-8");
      return { filePath: res.filePath };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.EXPORT_SVG_DIALOG,
    async (event, suggestedName: unknown, svgContent: unknown) => {
      assertTrustedSender(event);
      const win = BrowserWindow.getAllWindows()[0];
      const res = await dialog.showSaveDialog(win, {
        title: "Export SVG",
        defaultPath: String(suggestedName || "export.svg"),
        filters: [{ name: "Scalable Vector Graphics", extensions: ["svg"] }],
      });
      if (res.canceled || !res.filePath) return null;
      await fs.writeFile(res.filePath, String(svgContent), "utf-8");
      return { filePath: res.filePath };
    }
  );

  ipcMain.handle(IPC_CHANNELS.IMPORT_IMAGE_DIALOG, async (event) => {
    assertTrustedSender(event);
    const win = BrowserWindow.getAllWindows()[0];
    const res = await dialog.showOpenDialog(win, {
      title: "Import Raster Artwork",
      filters: [
        { name: "Raster Images", extensions: ["png", "jpg", "jpeg", "webp", "bmp"] },
      ],
      properties: ["openFile"],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    const buf = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase().replace(".", "") || "png";
    const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
    return {
      fileName: path.basename(filePath),
      dataUrl: `data:${mime};base64,${buf.toString("base64")}`,
    };
  });

  ipcMain.handle(IPC_CHANNELS.PLUGINS_DISCOVER, async (event) => {
    assertTrustedSender(event);
    return discoverDesktopPlugins();
  });

  ipcMain.handle(IPC_CHANNELS.PLUGINS_RUN_PYTHON, async (event, req: unknown) => {
    assertTrustedSender(event);
    return executePythonPluginSubprocess(req as PythonPluginRunRequest);
  });

  ipcMain.handle(IPC_CHANNELS.AI_DETECT_REGIONS, async (event, req: unknown) => {
    assertTrustedSender(event);
    return detectRegionsWithGemini(req as DetectRegionsRequest);
  });

  ipcMain.handle(IPC_CHANNELS.AI_PROMPT_WORKFLOW, async (event, req: unknown) => {
    assertTrustedSender(event);
    return runPromptWorkflowWithGemini(req as PromptWorkflowRequest);
  });

  ipcMain.handle(IPC_CHANNELS.AI_OPTIMIZE_SVG, async (event, req: unknown) => {
    assertTrustedSender(event);
    return optimizeSvgWithGemini(req as OptimizeSvgRequest);
  });

  // Prevent unhandled navigation in packaged builds
  app.on("web-contents-created", (_e: unknown, contents: unknown) => {
    const wc = contents as { on: (ev: string, cb: (e: { preventDefault: () => void }, url: string) => void) => void };
    wc.on("will-navigate", (ev, url) => {
      if (!url.startsWith("file://") && !url.startsWith("http://localhost:")) {
        ev.preventDefault();
      }
    });
  });
}
