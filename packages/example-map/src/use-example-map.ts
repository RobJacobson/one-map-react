import type { ViewState } from "one-map-react";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { cameraMatches, initialCamera, readCamera } from "./camera.js";
import type { CameraMap } from "./camera.js";

/** Backend choices offered by both application shells. */
export type ExampleBackend = "maplibre" | "mapbox";

interface Attachment {
  readonly backend: ExampleBackend;
  readonly generation: number;
  readonly camera: ViewState;
}

/**
 * Bounds map loading and camera handoff outside the keyed map tree, rejecting stale callbacks.
 * @param mapboxEnabled - Whether a public Mapbox token is configured.
 * @param native - Whether Mapbox orientation must come from native move events.
 * @param prepareMapbox - Optional token setup for the selected backend.
 * @returns Shared map callbacks and backend controls for either application shell.
 */
export const useExampleMap = (
  mapboxEnabled: boolean,
  native = false,
  prepareMapbox?: () => Promise<void>
) => {
  const [attachment, setAttachment] = useState<Attachment>({
    backend: "maplibre",
    generation: 0,
    camera: initialCamera,
  });
  const [status, setStatus] = useState<
    "loading" | "ready" | "switching" | "error"
  >("loading");
  const [error, setError] = useState<string>();
  const [camera, setCamera] = useState(initialCamera);
  const mapRef = useRef<CameraMap | null>(null);
  const observed = useRef(initialCamera);
  const observedGeneration = useRef(-1);
  const currentGeneration = useRef(0);
  const handledLoadGeneration = useRef(-1);
  const busy = useRef(false);
  const active = useRef(true);
  const verification = useRef<AbortController | null>(null);
  const loadingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const useObservedOrientation = native && attachment.backend === "mapbox";
  const attachMap = useCallback((map: CameraMap | null): void => {
    mapRef.current = map;
  }, []);
  const isCurrent = () =>
    active.current && currentGeneration.current === attachment.generation;

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      verification.current?.abort();
    };
  }, []);

  const fail = () => {
    if (!isCurrent()) {
      return;
    }
    verification.current ??= new AbortController();
    verification.current.abort();
    busy.current = false;
    setStatus("error");
    // Renderer errors can contain authenticated URLs; keep application guidance credential-free.
    setError(
      "The map could not load or restore its camera. Check network access and configuration, then retry."
    );
  };

  const failLoading = useEffectEvent(fail);
  useEffect(() => {
    if (status !== "loading" && status !== "switching") {
      return;
    }
    // Cold style resources get a loading budget; restoration has its own shorter deadline.
    const timer = setTimeout(() => failLoading(), 30_000);
    loadingTimer.current = timer;
    return () => clearTimeout(timer);
  }, [attachment.generation, status]);

  const onLoad = async (): Promise<void> => {
    const map = mapRef.current;
    if (
      !map ||
      !isCurrent() ||
      handledLoadGeneration.current === attachment.generation ||
      verification.current?.signal.aborted
    ) {
      return;
    }
    handledLoadGeneration.current = attachment.generation;
    clearTimeout(loadingTimer.current);
    verification.current?.abort();
    const controller = new AbortController();
    verification.current = controller;
    let poll: ReturnType<typeof setTimeout> | undefined;
    try {
      await withCameraDeadline(async () => {
        await map.jumpTo({
          center: [attachment.camera.longitude, attachment.camera.latitude],
          zoom: attachment.camera.zoom,
          bearing: attachment.camera.bearing,
          pitch: attachment.camera.pitch,
        });
        while (!controller.signal.aborted && isCurrent()) {
          const actual = await readCamera(
            map,
            useObservedOrientation,
            observed.current
          );
          if (controller.signal.aborted || !isCurrent()) {
            return;
          }
          // Native Mapbox orientation must come from this map's event, not the outgoing snapshot.
          const orientationObserved =
            !useObservedOrientation ||
            observedGeneration.current === attachment.generation;
          if (orientationObserved && cameraMatches(actual, attachment.camera)) {
            observed.current = actual;
            setCamera(actual);
            busy.current = false;
            setStatus("ready");
            return;
          }
          await new Promise<void>((resolve) => {
            poll = setTimeout(resolve, 50);
          });
        }
      }, controller.signal);
    } catch {
      if (!controller.signal.aborted) {
        fail();
      }
    } finally {
      clearTimeout(poll);
    }
  };

  /**
   * Switches the selected backend after capturing the current camera.
   * @param backend - Destination backend.
   * @returns Completion of preparation and attachment replacement.
   */
  const selectBackend = async (backend: ExampleBackend): Promise<void> => {
    if (
      !isCurrent() ||
      busy.current ||
      (backend === "mapbox" && !mapboxEnabled)
    ) {
      return;
    }
    if (backend === attachment.backend && status !== "error") {
      return;
    }
    busy.current = true;
    // The outgoing attachment can still emit load events during preparation.
    handledLoadGeneration.current = attachment.generation;
    setStatus("switching");
    setError(undefined);
    verification.current?.abort();
    const controller = new AbortController();
    verification.current = controller;
    try {
      const map = mapRef.current;
      const snapshot =
        status === "error" || !map
          ? attachment.camera
          : await withCameraDeadline(
              () => readCamera(map, useObservedOrientation, observed.current),
              controller.signal
            );
      if (controller.signal.aborted || !isCurrent()) {
        return;
      }
      if (backend === "mapbox" && prepareMapbox) {
        await withCameraDeadline(prepareMapbox, controller.signal);
        if (controller.signal.aborted || !isCurrent()) {
          return;
        }
      }
      currentGeneration.current += 1;
      observed.current = snapshot;
      setCamera(snapshot);
      setAttachment({
        backend,
        generation: currentGeneration.current,
        camera: snapshot,
      });
    } catch {
      if (!controller.signal.aborted) {
        fail();
      }
    }
  };

  const onMove = (event: { readonly viewState: ViewState }): void => {
    if (!isCurrent()) {
      return;
    }
    observed.current = event.viewState;
    observedGeneration.current = attachment.generation;
  };

  const inspectCamera = async (): Promise<void> => {
    const map = mapRef.current;
    if (!map || !isCurrent()) {
      return;
    }
    try {
      const actual = await readCamera(
        map,
        useObservedOrientation,
        observed.current
      );
      if (isCurrent()) {
        setCamera(actual);
      }
    } catch {
      fail();
    }
  };

  return {
    attachment,
    attachMap,
    status,
    error,
    camera,
    onLoad,
    onMove,
    onError: fail,
    selectBackend,
    inspectCamera,
  };
};

const noop = (): void => {};

/** Bounds camera waits and releases their timers when the attachment retires. */
const withCameraDeadline = async <Result>(
  operation: () => Promise<Result>,
  signal: AbortSignal
): Promise<Result> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel = noop;
  try {
    return await Promise.race([
      new Promise<never>((_resolve, reject) => {
        cancel = () => reject(new Error("Camera operation cancelled."));
        signal.addEventListener("abort", cancel);
        timer = setTimeout(
          () => reject(new Error("Camera operation timed out.")),
          10_000
        );
        if (signal.aborted) {
          cancel();
        }
      }),
      operation(),
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
};
