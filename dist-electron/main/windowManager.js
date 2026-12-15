import { BrowserWindow, shell } from "electron";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export function createMainWindow() {
    const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
    const preloadPath = path.resolve(__dirname, "../preload/index.js");
    const win = new BrowserWindow({
        width: 1440,
        height: 920,
        minWidth: 1120,
        minHeight: 720,
        title: "VectorForge",
        backgroundColor: "#0f1115",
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
    win.once("ready-to-show", () => {
        win.show();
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
