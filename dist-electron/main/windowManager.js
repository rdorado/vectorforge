import { BrowserWindow, Menu, shell } from "electron";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export function createMainWindow() {
    const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
    const preloadPath = path.resolve(__dirname, "../preload/index.cjs");
    // Disable Electron's default unstyled Chromium menu bar so our styled in-app menu is primary.
    Menu.setApplicationMenu(null);
    const win = new BrowserWindow({
        width: 1440,
        height: 920,
        minWidth: 1120,
        minHeight: 720,
        title: "VectorForge",
        backgroundColor: "#0f1115",
        autoHideMenuBar: true,
        show: false,
        webPreferences: {
            preload: preloadPath,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
            spellcheck: false,
        },
    });
    win.removeMenu();
    win.once("ready-to-show", () => {
        win.show();
    });
    win.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedUrl) => {
        console.error(`[VectorForge Electron] Failed to load "${validatedUrl}" (${String(errorCode)}): ${String(errorDescription)}`);
    });
    // Security: Deny new Electron windows; open safe external HTTPS URLs in OS browser.
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith("https://")) {
            void shell.openExternal(url);
        }
        return { action: "deny" };
    });
    if (isDev && process.env.VITE_DEV_SERVER_URL) {
        void win.loadURL(process.env.VITE_DEV_SERVER_URL);
    }
    else {
        const prodHtml = path.resolve(__dirname, "../../dist/index.html");
        void win.loadFile(prodHtml);
    }
    return win;
}
