/**
 * Dedicated Web Worker entry for off-main-thread raster pixel passes.
 * Isolates heavy ImageData buffer transforms from React UI rendering.
 */
import {
  applyBackgroundRemoval,
  applyBoxBlur,
  applyColorQuantization,
  applyContrastBrightness,
  applyDenoise,
  applyLevelsGamma,
  applySharpen,
  applySobelEdgeDetect,
  applyThreshold,
} from "../engine/rasterFilters";

export interface WorkerFilterMessage {
  id: string;
  op:
    | "contrast"
    | "levels"
    | "sharpen"
    | "blur"
    | "denoise"
    | "quantize"
    | "threshold"
    | "edge_detect"
    | "bg_remove";
  width: number;
  height: number;
  buffer: ArrayBuffer;
  params: Record<string, number | boolean>;
}

self.onmessage = (event: MessageEvent<WorkerFilterMessage>) => {
  const { id, op, width, height, buffer, params } = event.data;
  const src = new ImageData(new Uint8ClampedArray(buffer), width, height);
  let out: ImageData;

  switch (op) {
    case "contrast":
      out = applyContrastBrightness(src, Number(params.contrast ?? 0), Number(params.brightness ?? 0));
      break;
    case "levels":
      out = applyLevelsGamma(
        src,
        Number(params.blackPoint ?? 0),
        Number(params.whitePoint ?? 255),
        Number(params.gamma ?? 1)
      );
      break;
    case "sharpen":
      out = applySharpen(src, Number(params.amount ?? 0.5));
      break;
    case "blur":
      out = applyBoxBlur(src, Number(params.radius ?? 1));
      break;
    case "denoise":
      out = applyDenoise(src, Number(params.strength ?? 1));
      break;
    case "quantize":
      out = applyColorQuantization(src, Number(params.colors ?? 6));
      break;
    case "threshold":
      out = applyThreshold(src, Number(params.threshold ?? 128), Boolean(params.invert ?? false));
      break;
    case "edge_detect":
      out = applySobelEdgeDetect(src, Number(params.sensitivity ?? 1.2));
      break;
    case "bg_remove":
      out = applyBackgroundRemoval(src, Number(params.tolerance ?? 30));
      break;
    default:
      out = src;
  }

  const outBuf = out.data.buffer;
  (self as unknown as { postMessage: (msg: unknown, transfer: Transferable[]) => void }).postMessage(
    { id, width: out.width, height: out.height, buffer: outBuf },
    [outBuf]
  );
};
