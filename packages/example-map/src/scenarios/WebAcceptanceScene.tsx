import { createElement, useEffect } from "react";
import type {
  ComponentProps,
  ComponentType,
  ReactElement,
  ReactNode,
} from "react";
import type {
  Map as MapboxMap,
  Source as MapboxSource,
  Layer as MapboxLayer,
  Marker as MapboxMarker,
  Popup as MapboxPopup,
  GeolocateControl as MapboxGeolocateControl,
  ScaleControl as MapboxScaleControl,
  AttributionControl as MapboxAttributionControl,
  NavigationControl as MapboxNavigationControl,
  FullscreenControl as MapboxFullscreenControl,
  MapRef as MapboxMapRef,
} from "react-map-gl/mapbox";
import type {
  Map as MaplibreMap,
  Source as MaplibreSource,
  Layer as MaplibreLayer,
  Marker as MaplibreMarker,
  Popup as MaplibrePopup,
  GeolocateControl as MaplibreGeolocateControl,
  ScaleControl as MaplibreScaleControl,
  AttributionControl as MaplibreAttributionControl,
  NavigationControl as MaplibreNavigationControl,
  FullscreenControl as MaplibreFullscreenControl,
  MapRef as MaplibreMapRef,
} from "react-map-gl/maplibre";

import type { AcceptanceScenario } from "../acceptance-selection.js";
import type { NativeLocationButtonProps } from "./NativeLocationButton.js";
import type { WebBackend, WebSceneComponents } from "./scene-components.js";
import type { RunnerResult } from "./use-runner-commands.js";
import { WebCameraApp } from "./WebCameraApp.js";
import {
  useWebCorrectionProbe,
  WebCorrectionsApp,
} from "./WebCorrectionsApp.js";
import { WebLifecycleApp } from "./WebLifecycleApp.js";
import { WebQueriesApp } from "./WebQueriesApp.js";
import { WebSourcesApp } from "./WebSourcesApp.js";
import { WebTf07App } from "./WebTf07App.js";
import { WebTf07Focused } from "./WebTf07Focused.js";
import { WebTf08App } from "./WebTf08App.js";
import { WebTf09App } from "./WebTf09App.js";

type BrowserMapRef = MapboxMapRef | MaplibreMapRef;

interface RenderedSources {
  getSource(
    id: string
  ): { serialize(): object; getVideo?(): HTMLVideoElement } | undefined;
}

interface RenderingMap extends RenderedSources {
  on(event: "render", listener: () => void): void;
  off(event: "render", listener: () => void): void;
  getLayer(id: string): ReturnType<BrowserMapRef["getLayer"]>;
  getTerrain(): ReturnType<BrowserMapRef["getTerrain"]>;
  getProjection(): ReturnType<BrowserMapRef["getProjection"]>;
  getLight(): ReturnType<BrowserMapRef["getLight"]>;
}

interface Renderer {
  readonly Map: {
    "mapbox-web": typeof MapboxMap;
    "maplibre-web": typeof MaplibreMap;
  }[WebBackend];
  readonly Source: typeof MapboxSource | typeof MaplibreSource;
  readonly Layer: typeof MapboxLayer | typeof MaplibreLayer;
  readonly Marker: typeof MapboxMarker | typeof MaplibreMarker;
  readonly Popup: typeof MapboxPopup | typeof MaplibrePopup;
  readonly GeolocateControl:
    | typeof MapboxGeolocateControl
    | typeof MaplibreGeolocateControl;
  readonly ScaleControl:
    | typeof MapboxScaleControl
    | typeof MaplibreScaleControl;
  readonly AttributionControl:
    | typeof MapboxAttributionControl
    | typeof MaplibreAttributionControl;
  readonly NavigationControl:
    | typeof MapboxNavigationControl
    | typeof MaplibreNavigationControl;
  readonly FullscreenControl:
    | typeof MapboxFullscreenControl
    | typeof MaplibreFullscreenControl;
}

interface WebAcceptanceOptions<Handle extends BrowserMapRef> {
  readonly backend: WebBackend;
  readonly renderer: Renderer;
  readonly useMap: () => { readonly current?: Handle };
  readonly namedRendering: (map: Handle) => Promise<object>;
  readonly renderMedia: ComponentProps<typeof WebTf09App>["renderMedia"];
  readonly globalStateScene?: ComponentType;
}

/**
 * Binds web acceptance routes and controls to one react-map-gl entry.
 *
 * @param options - Selected renderer components and backend-specific probes.
 * @returns The acceptance screen for the selected backend.
 */
export const createWebAcceptance = <Handle extends BrowserMapRef>({
  backend,
  renderer,
  useMap,
  namedRendering,
  renderMedia,
  globalStateScene: GlobalStateScene,
}: WebAcceptanceOptions<Handle>): ComponentType<{
  readonly scenario: AcceptanceScenario;
}> => {
  const {
    Map: BrowserMap,
    Source,
    Layer,
    Marker,
    ScaleControl,
    AttributionControl,
    NavigationControl,
    FullscreenControl,
  } = renderer;
  const components: WebSceneComponents = {
    platform: "web",
    Map: BrowserMap,
    Source,
    Layer,
    Marker,
  };

  const WebAcceptanceScene = ({
    scenario,
  }: {
    readonly scenario: AcceptanceScenario;
  }): ReactElement => {
    switch (scenario) {
      case "tf03":
        return <WebLifecycleApp components={components} />;
      case "tf04":
        return <WebCameraApp components={components} />;
      case "tf05":
        return <WebSourcesApp components={components} />;
      case "tf06":
        return <WebQueriesApp Map={BrowserMap} Source={Source} Layer={Layer} />;
      case "corrections":
        return (
          <WebCorrectionsApp
            components={components}
            probe={<CorrectionProbe />}
          />
        );
      case "tf07":
        return (
          <WebTf07App
            renderLocation={WebLocationControl}
            renderNavigation={renderNavigation}
            renderScale={renderScale}
            components={components}
            renderPopup={renderPopup}
          />
        );
      case "tf07-focused":
        return (
          <WebTf07Focused
            renderLocation={WebLocationControl}
            controls={
              <>
                <NavigationControl />
                <FullscreenControl />
              </>
            }
            components={components}
          />
        );
      case "tf08":
        return (
          <WebTf08App
            renderLocation={WebLocationControl}
            navigationControl={<NavigationControl position="top-right" />}
            ornamentControls={
              <>
                <AttributionControl position="bottom-right" />
                <ScaleControl position="bottom-left" />
              </>
            }
            components={components}
            backend={backend}
            renderCoveragePopup={renderCoveragePopup}
          />
        );
      case "tf09":
        return (
          <WebTf09App
            components={components}
            backend={backend}
            renderProbe={RenderingProbe}
            renderMedia={renderMedia}
          />
        );
      case "global-state":
        if (!GlobalStateScene) {
          throw new Error(
            "This selected fixture is unavailable on Mapbox web."
          );
        }
        return <GlobalStateScene />;
      case "tf07-retained":
        throw new Error("tf07-retained requires a native acceptance host.");
      case "tf06-lifetimes":
      case "tf08-storage":
      case "tf09-model":
        throw new Error(
          backend === "mapbox-web"
            ? "This selected fixture is unavailable on Mapbox web."
            : "This selected fixture is native-only."
        );
      default:
        scenario satisfies never;
        throw new Error(`Unknown web acceptance scenario: ${scenario}`);
    }
  };

  const CorrectionProbe = () => {
    useWebCorrectionProbe(useMap().current?.getMap());
    return null;
  };

  const RenderingProbe = ({
    attachNamed,
  }: {
    readonly attachNamed: (read: (() => RunnerResult) | undefined) => void;
  }) => {
    const map = useMap().current;
    useEffect(() => {
      if (!map) {
        return;
      }
      const rendering: RenderingMap = map;
      attachNamed(() => namedRendering(map));
      let renderedFrames = 0;
      let frameShade: boolean | undefined;
      const observeFrame = () => {
        renderedFrames += 1;
        frameShade = !!rendering.getLayer("shade");
      };
      rendering.on("render", observeFrame);
      window.__oneMapTf09Inspect = () => ({
        shade: !!rendering.getLayer("shade"),
        frameShade,
        renderedFrames,
        canvas: !!rendering.getSource("canvas"),
        video: !!rendering.getSource("video"),
        videoState: (() => {
          const video = rendering.getSource("video")?.getVideo?.();
          return video
            ? {
                readyState: video.readyState,
                paused: video.paused,
                time: video.currentTime,
                width: video.videoWidth,
                height: video.videoHeight,
                error: video.error?.message,
              }
            : undefined;
        })(),
        custom: !!rendering.getLayer("custom"),
        canvasCoordinates: rendering.getSource("canvas")?.serialize(),
        terrain: rendering.getTerrain(),
        projection: rendering.getProjection(),
        light: rendering.getLight(),
      });
      return () => {
        rendering.off("render", observeFrame);
        delete window.__oneMapTf09Inspect;
        attachNamed(undefined);
      };
    }, [map, attachNamed]);
    return null;
  };

  const renderPopup = (
    children: ReactNode,
    onOpen: () => void,
    onClose: () => void
  ): ReactNode => {
    const { Popup } = renderer;
    return (
      <Popup
        longitude={-122.3}
        latitude={47.63}
        closeOnClick={false}
        closeOnMove={false}
        onOpen={onOpen}
        onClose={onClose}
      >
        {children}
      </Popup>
    );
  };

  const renderCoveragePopup = (children: ReactNode): ReactNode => {
    const { Popup } = renderer;
    return (
      <Popup
        longitude={-122.35}
        latitude={47.61}
        closeButton={false}
        closeOnClick={false}
      >
        {children}
      </Popup>
    );
  };

  const renderNavigation = () =>
    createElement(NavigationControl, { position: "top-right" });

  const renderScale = (unit: "metric" | "imperial") =>
    createElement(ScaleControl, { position: "bottom-left", unit });

  /** Browser acquisition and camera behavior are owned by the selected wrapper. */
  const WebLocationControl = ({
    onGeolocate,
    onError,
    zoom,
    corner,
  }: Pick<
    NativeLocationButtonProps,
    "onGeolocate" | "onError" | "zoom" | "corner"
  >) => {
    const { GeolocateControl } = renderer;
    return (
      <GeolocateControl
        position={corner === "right" ? "top-right" : "top-left"}
        showUserLocation={false}
        fitBoundsOptions={{ maxZoom: zoom ?? 14 }}
        onGeolocate={(event) =>
          onGeolocate?.({
            lngLat: [event.coords.longitude, event.coords.latitude],
            accuracy: event.coords.accuracy,
            timestamp: event.timestamp,
          })
        }
        onError={onError}
      />
    );
  };

  return WebAcceptanceScene;
};

interface CustomProbeEvents {
  on(event: "tf10-probe", listener: () => void): void;
  off(event: "tf10-probe", listener: () => void): void;
}

interface CustomProbeEmitter {
  fire(event: "tf10-probe"): void;
}

/** Web map methods used by the named rendering observations. */
export interface WebNamedMap extends CustomProbeEvents {
  /** Accesses the stock renderer’s gesture state and custom event dispatch. */
  getMap(): {
    readonly dragPan: {
      isEnabled(): boolean;
      disable(): void;
      enable(): void;
    };
    fire:
      | ReturnType<BrowserMapRef["getMap"]>["fire"]
      | CustomProbeEmitter["fire"];
  };
  /** Checks a rendered source by ID. */
  getSource(id: string): object | undefined;
  /** Checks a rendered layer by ID. */
  getLayer(id: string): object | undefined;
  /** Reads the canvas tag. */
  getCanvas(): Pick<HTMLCanvasElement, "tagName">;
  /** Reads layer IDs from the attached style. */
  getStyle(): { readonly layers: ReadonlyArray<{ readonly id: string }> };
}

/**
 * Reads the renderer operations shared by the two named browser probes.
 *
 * @param selected - The attached react-map-gl handle.
 * @returns Gesture, event, style, and source observations.
 */
export const readWebNamedRendering = (
  selected: WebNamedMap
): WebNamedRendering => {
  const renderer = selected.getMap();
  const handler = renderer.dragPan;
  const before = handler.isEnabled();
  let disabled;
  try {
    handler.disable();
    disabled = handler.isEnabled();
  } finally {
    if (before) {
      handler.enable();
    }
  }
  let eventCalls = 0;
  const listener = () => {
    eventCalls += 1;
  };
  // Both pinned web SDKs accept custom event names at runtime.
  const events: CustomProbeEvents = selected;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- MapLibre’s overload exposes only registered event names.
  const emitter = renderer as CustomProbeEmitter;
  events.on("tf10-probe", listener);
  try {
    emitter.fire("tf10-probe");
  } finally {
    events.off("tf10-probe", listener);
  }
  emitter.fire("tf10-probe");
  return {
    dragPan: { before, disabled, restored: handler.isEnabled() },
    source: !!selected.getSource("point"),
    layer: !!selected.getLayer("known"),
    canvas: selected.getCanvas().tagName === "CANVAS",
    styleLayer: selected
      .getStyle()
      .layers.some((layer) => layer.id === "known"),
    eventCalls,
  };
};

/** Gesture, event, source, and style observations from the shared browser probe. */
export interface WebNamedRendering {
  readonly dragPan: {
    readonly before: boolean;
    readonly disabled: boolean;
    readonly restored: boolean;
  };
  readonly source: boolean;
  readonly layer: boolean;
  readonly canvas: boolean;
  readonly styleLayer: boolean;
  readonly eventCalls: number;
}
