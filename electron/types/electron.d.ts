declare module "electron" {
  export interface BrowserWindowConstructorOptions {
    width?: number;
    height?: number;
    minWidth?: number;
    minHeight?: number;
    title?: string;
    backgroundColor?: string;
    titleBarStyle?: "default" | "hidden" | "hiddenInset" | "customButtonsOnHover";
    autoHideMenuBar?: boolean;
    show?: boolean;
    webPreferences?: {
      preload?: string;
      contextIsolation?: boolean;
      nodeIntegration?: boolean;
      sandbox?: boolean;
      webSecurity?: boolean;
      spellcheck?: boolean;
    };
  }

  export interface WebFrameMain {
    url: string;
  }

  export interface IpcMainInvokeEvent {
    sender: unknown;
    senderFrame: WebFrameMain;
  }

  export class BrowserWindow {
    constructor(options?: BrowserWindowConstructorOptions);
    loadURL(url: string): Promise<void>;
    loadFile(filePath: string): Promise<void>;
    show(): void;
    close(): void;
    removeMenu(): void;
    once(event: string, listener: () => void): this;
    on(event: string, listener: () => void): this;
    static getAllWindows(): BrowserWindow[];
    static fromWebContents(webContents: unknown): BrowserWindow | null;
    webContents: {
      setWindowOpenHandler(
        handler: (details: { url: string }) => { action: "allow" | "deny" }
      ): void;
      on(event: string, listener: (...args: unknown[]) => void): void;
    };
  }

  export const Menu: {
    setApplicationMenu(menu: null): void;
  };

  export const app: {
    whenReady(): Promise<void>;
    quit(): void;
    getPath(name: "home" | "userData" | "documents"): string;
    on(event: string, listener: (...args: unknown[]) => void): void;
  };

  export const ipcMain: {
    handle(
      channel: string,
      listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => Promise<unknown> | unknown
    ): void;
  };

  export const ipcRenderer: {
    invoke(channel: string, ...args: unknown[]): Promise<unknown>;
  };

  export const contextBridge: {
    exposeInMainWorld(apiKey: string, api: unknown): void;
  };

  export const dialog: {
    showOpenDialog(
      win: BrowserWindow | undefined,
      options: {
        title?: string;
        filters?: Array<{ name: string; extensions: string[] }>;
        properties?: Array<"openFile" | "openDirectory" | "multiSelections">;
      }
    ): Promise<{ canceled: boolean; filePaths: string[] }>;
    showSaveDialog(
      win: BrowserWindow | undefined,
      options: {
        title?: string;
        defaultPath?: string;
        filters?: Array<{ name: string; extensions: string[] }>;
      }
    ): Promise<{ canceled: boolean; filePath?: string }>;
  };

  export const shell: {
    openExternal(url: string): Promise<void>;
  };

  export const session: {
    defaultSession: {
      webRequest: {
        onHeadersReceived(
          listener: (
            details: { responseHeaders?: Record<string, string[]> },
            callback: (resp: { responseHeaders?: Record<string, string[]> }) => void
          ) => void
        ): void;
      };
    };
  };
}
