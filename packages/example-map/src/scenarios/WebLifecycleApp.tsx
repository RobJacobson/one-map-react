import type { ViewState } from "one-map-react";
import { useEffect, useRef, useState } from "react";

import { emptyStyle, initialViewState } from "./map-fixture.js";
import { renderRouteSource } from "./render-route-source.js";
import { coordinateTuple } from "./scene-components.js";
import type { SceneMap, WebSceneComponents } from "./scene-components.js";

declare global {
  interface Window {
    /** Public-ref observations for the actual attached lifecycle map. */
    __oneMapLifecycle?: {
      readonly camera: () => Promise<ViewState>;
      readonly routeFeatures: () => Promise<number>;
    };
  }
}

interface WebLifecycleAppProps {
  readonly components: WebSceneComponents;
}

interface DrawingContextRecord {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGLRenderingContext;
}

interface ContextPair {
  readonly first: DrawingContextRecord | null;
  readonly second: DrawingContextRecord | null;
  readonly error: string | null;
}

type SmokeMode = "route" | "reuse" | "gl";

type CanvasIdentity = "none" | "first" | "same" | "new" | "missing";

type ContextIdentity = "internal" | "first" | "second" | "unavailable";

interface SmokeReport {
  readonly loads: number;
  readonly styles: number;
  readonly errors: number;
  readonly canvas: CanvasIdentity;
  readonly context: ContextIdentity;
  readonly done: boolean;
}

/**
 * Web example shell with the TF03 reuse and external-context smoke.
 *
 * `?tf03=reuse&auto=1` remounts once after the style loads and records
 * whether the canvas node survived. `?tf03=gl&auto=1` constructs a map
 * with one drawing context, then remounts with another. The reused map
 * should keep the first canvas.
 */
export const WebLifecycleApp = ({ components }: WebLifecycleAppProps) => {
  const mapRef = useRef<SceneMap>(null);
  const styleObserved = useRef<number | undefined>(undefined);
  const firstCanvas = useRef<HTMLCanvasElement | null>(null);
  const advanced = useRef(false);
  const search = smokeSearch();
  const [contexts] = useState(createContextPair);
  const [generation, setGeneration] = useState(0);
  const [activeContext, setActiveContext] = useState<"first" | "second">(
    "first"
  );
  const [report, setReport] = useState(initialReport);
  const mode = search.mode;
  const auto = search.auto;
  const gl = drawingContext(contexts, mode, activeContext);
  const status = statusText(mode, report);

  useEffect(() => {
    const probe = {
      camera: async () => {
        if (!mapRef.current) {
          throw new Error("Lifecycle map is detached.");
        }
        const map = mapRef.current;
        const [center, zoom, bearing, pitch] = await Promise.all([
          map.getCenter(),
          map.getZoom(),
          map.getBearing(),
          map.getPitch(),
        ]);
        const [longitude, latitude] = coordinateTuple(center);
        return { longitude, latitude, zoom, bearing, pitch };
      },
      routeFeatures: async () => {
        if (!mapRef.current) {
          throw new Error("Lifecycle map is detached.");
        }
        return (
          await mapRef.current.queryRenderedFeatures(undefined, {
            layers: ["route-line"],
          })
        ).length;
      },
    };
    window.__oneMapLifecycle = probe;
    return () => {
      if (window.__oneMapLifecycle === probe) {
        delete window.__oneMapLifecycle;
      }
    };
  }, [generation]);

  useEffect(() => {
    // oxlint-disable-next-line eslint/no-console -- Preserve the acceptance scenario’s console output.
    console.log(status);
  }, [status]);

  useEffect(() => {
    if (!auto || advanced.current || report.done) {
      return;
    }

    if (mode === "gl" && contexts?.error) {
      advanced.current = true;
      // eslint-disable-next-line react/set-state-in-effect -- The acceptance harness records an unavailable GL context before advancing its scripted lifecycle.
      setReport((current) => ({
        ...current,
        context: "unavailable",
        done: true,
      }));
      return;
    }

    if (
      mode === "reuse" &&
      report.loads >= 1 &&
      report.styles >= 1 &&
      generation === 0
    ) {
      advanced.current = true;
      setGeneration(1);
    }

    if (
      mode === "gl" &&
      report.loads >= 1 &&
      report.context === "first" &&
      generation === 0
    ) {
      advanced.current = true;
      setActiveContext("second");
      setGeneration(1);
    }

    if (
      mode === "gl" &&
      report.loads >= 1 &&
      report.context !== "first" &&
      generation === 0
    ) {
      advanced.current = true;
      setReport((current) => ({ ...current, done: true }));
    }
  }, [auto, contexts, generation, mode, report]);

  const noteCanvas = (field: "loads" | "styles" | "errors") => {
    const canvas = attachedCanvas();
    const canvasIdentity = canvasIdentityFor(canvas, firstCanvas, generation);
    const context = contextIdentityFor(contexts);

    setReport((current) => {
      const loads = field === "loads" ? current.loads + 1 : current.loads;
      const styles = field === "styles" ? current.styles + 1 : current.styles;
      const errors = field === "errors" ? current.errors + 1 : current.errors;
      const finished =
        (mode === "reuse" || mode === "gl") && generation >= 1 && loads >= 2;

      return {
        loads,
        styles,
        errors,
        canvas: canvasIdentity,
        context: mode === "gl" ? context : "internal",
        done: current.done || finished,
      };
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <div style={{ display: "flex", gap: 8, padding: 8 }}>
        <button
          type="button"
          onClick={() => {
            void mapRef.current?.flyTo({
              center: [-122.32, 47.64],
              duration: 1000,
            });
          }}
        >
          Fly north
        </button>
        <button
          type="button"
          onClick={() => {
            setGeneration((current) => current + 1);
          }}
        >
          Remount
        </button>
        <button
          type="button"
          onClick={() => {
            const url = new URL(window.location.href);
            url.searchParams.set("tf03", "reuse");
            url.searchParams.set("auto", "1");
            window.location.assign(url);
          }}
        >
          Run reuse
        </button>
        <button
          type="button"
          onClick={() => {
            const url = new URL(window.location.href);
            url.searchParams.set("tf03", "gl");
            url.searchParams.set("auto", "1");
            window.location.assign(url);
          }}
        >
          Run external context
        </button>
      </div>
      <p id="tf03-status" style={{ margin: 0, padding: 8 }}>
        {status}
      </p>
      <components.Map
        initialViewState={initialViewState}
        mapStyle={emptyStyle}
        key={generation}
        ref={(map) => {
          mapRef.current = map;
        }}
        reuseMaps={mode === "reuse" || mode === "gl"}
        gl={gl}
        style={{ width: "100%", height: "100%", flex: 1 }}
        onLoad={() => {
          noteCanvas("loads");
        }}
        onIdle={() => {
          if (styleObserved.current === generation) {
            return;
          }
          styleObserved.current = generation;
          noteCanvas("styles");
        }}
        onError={() => {
          noteCanvas("errors");
        }}
        onMove={(event) => {
          // oxlint-disable-next-line eslint/no-console -- Preserve the acceptance scenario’s console output.
          console.log(
            event.originalEvent ? "user" : "unknown",
            event.viewState
          );
        }}
      >
        {renderRouteSource(components)}
      </components.Map>
    </div>
  );
};

const smokeSearch = () => {
  const params = new URLSearchParams(window.location.search);
  const value = params.get("tf03");
  const mode: SmokeMode = value === "reuse" || value === "gl" ? value : "route";

  return { mode, auto: params.get("auto") === "1" };
};

const createContextPair = (): ContextPair | null => {
  if (smokeSearch().mode !== "gl") {
    return null;
  }

  try {
    return {
      first: createDrawingContext(),
      second: createDrawingContext(),
      error: null,
    };
  } catch (error) {
    return {
      first: null,
      second: null,
      error: error instanceof Error ? error.message : "WebGL is unavailable.",
    };
  }
};

const createDrawingContext = (): DrawingContextRecord => {
  const canvas = document.createElement("canvas");

  canvas.width = 256;
  canvas.height = 256;

  const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");

  if (!gl) {
    throw new Error("WebGL is unavailable.");
  }

  return { canvas, gl };
};

const drawingContext = (
  contexts: ContextPair | null,
  mode: SmokeMode,
  activeContext: "first" | "second"
): WebGLRenderingContext | undefined => {
  if (mode !== "gl" || !contexts) {
    return undefined;
  }

  const record = activeContext === "second" ? contexts.second : contexts.first;

  return record?.gl;
};

const attachedCanvas = (): HTMLCanvasElement | null =>
  document.querySelector("canvas");

const canvasIdentityFor = (
  canvas: HTMLCanvasElement | null,
  firstCanvas: { current: HTMLCanvasElement | null },
  generation: number
): CanvasIdentity => {
  if (!canvas) {
    return "missing";
  }

  if (!firstCanvas.current) {
    firstCanvas.current = canvas;
    return "first";
  }

  if (generation === 0) {
    return "first";
  }

  return canvas === firstCanvas.current ? "same" : "new";
};

const contextWasPainted = (record: DrawingContextRecord | null): boolean => {
  const gl = record?.gl;

  if (!gl || !("readPixels" in gl)) {
    return false;
  }

  const context = gl;
  const pixels = new Uint8Array(4);

  context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixels);

  return pixels[3] > 0;
};

const contextIdentityFor = (contexts: ContextPair | null): ContextIdentity => {
  if (!contexts) {
    return "internal";
  }

  if (contexts.error) {
    return "unavailable";
  }

  const firstPainted = contextWasPainted(contexts.first);
  const secondPainted = contextWasPainted(contexts.second);

  if (secondPainted) {
    return "second";
  }

  if (firstPainted) {
    return "first";
  }

  return "internal";
};

const initialReport = (): SmokeReport => ({
  loads: 0,
  styles: 0,
  errors: 0,
  canvas: "none",
  context: "internal",
  done: false,
});

const statusText = (mode: SmokeMode, report: SmokeReport): string =>
  `TF03 mode=${mode} loads=${report.loads} styles=${report.styles} errors=${report.errors} canvas=${report.canvas} context=${report.context} done=${report.done ? 1 : 0}`;
