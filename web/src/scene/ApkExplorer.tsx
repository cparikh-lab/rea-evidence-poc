import { useEffect, useRef, useState } from "react";
import type { AppBench, LayerId } from "../data";
import { formatBytes, formatExactBytes, humanizeByteCopy } from "../data";
import { createApkScene, type SceneHandle } from "./apkScene";

const LABELS: Record<LayerId, string> = {
  packaging: "ZIP / 16 KB alignment",
  dex: "DEX multidex slabs",
  jni: "JNI bridge",
  native: "Native .so modules",
};

function layerSize(app: AppBench, layer: LayerId): { bytes: number; label: string } {
  if (layer === "packaging") {
    return { bytes: app.apk.bytes, label: "APK" };
  }
  if (layer === "dex") {
    return { bytes: app.dex.bytes, label: "DEX" };
  }
  if (layer === "jni") {
    return { bytes: app.flagship.bytes, label: app.flagship.name };
  }
  return { bytes: app.apk.arm64NativeBytes, label: "arm64 native" };
}

export function ApkExplorer({
  app,
  theme,
}: {
  app: AppBench;
  theme: "light" | "dark";
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<SceneHandle | null>(null);
  const [layer, setLayer] = useState<LayerId | null>(null);
  const [webgl, setWebgl] = useState(true);
  const selected = layer ?? "packaging";
  const size = layerSize(app, selected);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const handle = createApkScene(canvas, setLayer);
      sceneRef.current = handle;
      handle.setTheme(theme);
      handle.setApp(app);
      return () => {
        handle.dispose();
        sceneRef.current = null;
      };
    } catch {
      setWebgl(false);
      return;
    }
  }, []);

  useEffect(() => {
    sceneRef.current?.setApp(app);
    setLayer(null);
  }, [app]);

  useEffect(() => {
    sceneRef.current?.setTheme(theme);
  }, [theme]);

  return (
    <div className="scene-shell">
      <div className="scene-toolbar">
        <div>
          <p className="kicker">3D architecture</p>
          <h2>
            {app.shortName} {app.versionName}
          </h2>
          <p className="muted">
            Drag to orbit. Hover or click a slab. Particles follow the evidence path from
            packaging to native code.
          </p>
        </div>
        <button type="button" onClick={() => sceneRef.current?.resetView()}>
          Reset view
        </button>
      </div>
      {webgl ? (
        <div className="scene-canvas">
          <canvas ref={canvasRef} />
        </div>
      ) : (
        <div className="scene-fallback">
          WebGL is unavailable. The layer notes below still describe the same stack.
        </div>
      )}
      <div className="layer-readout">
        <p className="kicker">{layer ? LABELS[layer] : "Select a layer"}</p>
        <p>{humanizeByteCopy(app.layers[selected])}</p>
        <p className="mono muted" title={formatExactBytes(size.bytes)}>
          {size.label} {formatBytes(size.bytes)}
        </p>
      </div>
    </div>
  );
}
