import { act, fireEvent, render } from "@testing-library/react";
import type { GeolocationPosition } from "one-map-react";
import {
  Layer as NativeLayer,
  Map as NativeMap,
  MapProvider,
  Marker as NativeMarker,
  Source as NativeSource,
  useMap,
} from "one-map-react/mapbox-native";
import type { ReactNode } from "react";
import {
  Layer,
  Map as BrowserMap,
  Marker,
  Source,
} from "react-map-gl/maplibre";
import { expect, test, vi } from "vite-plus/test";

import { GlobalStateApp } from "../src/scenarios/GlobalStateApp.js";
import { createNativeSceneComponents } from "../src/scenarios/native-scene-components.js";
import type { NativeLocationButtonProps } from "../src/scenarios/NativeLocationButton.js";
import type { WebSceneComponents } from "../src/scenarios/scene-components.js";
import { Tf07Scene } from "../src/scenarios/Tf07Scene.js";
import { Tf08AcceptanceScene } from "../src/scenarios/Tf08AcceptanceScene.js";
import type { Tf08AcceptanceProbe } from "../src/scenarios/Tf08AcceptanceScene.js";
import { Tf09Scene } from "../src/scenarios/Tf09Scene.js";
import type { Tf09Probe } from "../src/scenarios/Tf09Scene.js";

interface MarkerProps {
  readonly id?: string;
  readonly draggable?: boolean;
  readonly onClick?: (...args: Array<never>) => void;
  readonly onDragStart?: (...args: Array<never>) => void;
  readonly onDrag?: (...args: Array<never>) => void;
  readonly onDragEnd?: (...args: Array<never>) => void;
}

interface FixtureMapProps {
  children?: ReactNode;
  mapStyle?: { name?: string; state?: object };
  options?: object;
  canvasContextAttributes?: object;
  terrain?: unknown;
  light?: { color: string; intensity: number };
  onIdle?: () => void;
  onClick?: (event: {
    lngLat: readonly [number, number];
    point: readonly [number, number];
    features: ReadonlyArray<object>;
  }) => void;
}

const fixture = vi.hoisted(() => {
  const props: FixtureMapProps = {};
  const markers: Array<MarkerProps> = [];
  return { props, markers };
});

const markerId = (marker: MarkerProps): string | undefined => marker.id;

const isPopupCloseEvent = ([event]: Array<unknown>): boolean =>
  event === "popup-close";

const signalAborted = (signal: AbortSignal): boolean => signal.aborted;

vi.mock("one-map-react/native-extensions", () => ({
  Images: () => null,
  UserLocation: ({
    position,
  }: {
    position?: { lngLat: readonly [number, number] };
  }) => (
    <output data-testid="supplied-location">
      {position ? JSON.stringify(position.lngLat) : "hidden"}
    </output>
  ),
}));

vi.mock("one-map-react/mapbox-native", async () => {
  const react = await import("react");
  return {
    Map: react.forwardRef((props: FixtureMapProps, ref) => {
      fixture.props = props;
      react.useImperativeHandle(ref, () => ({
        getWrapperMap: async () => ({
          getCanvas: () => ({
            toDataURL: () => "data:image/png;base64,fixture",
          }),
        }),
        queryTerrainElevation: async () => null,
        getCenter: async () => [0, 0],
        getZoom: async () => 2,
        queryRenderedFeatures: async () => [{ id: 9009 }],
      }));
      return react.createElement("div", {}, props.children);
    }),
    MapProvider: ({ children }: { children?: ReactNode }) => children,
    useMap: () => ({}),
    Source: ({ children }: { children?: ReactNode }) => children,
    Layer: () => null,
    Marker: (props: MarkerProps) => {
      fixture.markers.push(props);
      return null;
    },
  };
});

const nativeSceneComponents = createNativeSceneComponents("mapbox-native", {
  Layer: NativeLayer,
  Map: NativeMap,
  MapProvider,
  Marker: NativeMarker,
  Source: NativeSource,
  useMap,
});

vi.mock("react-map-gl/maplibre", async () => {
  const react = await import("react");
  return {
    Map: react.forwardRef((props: FixtureMapProps, ref) => {
      fixture.props = props;
      react.useImperativeHandle(ref, () => ({
        getCanvas: () => ({ toDataURL: () => "data:image/png;base64,fixture" }),
        getMap: () => ({ getTerrain: () => null }),
        queryTerrainElevation: () => null,
        getCenter: () => ({ lng: 0, lat: 0 }),
        getZoom: () => 2,
        queryRenderedFeatures: () => [{ id: 9009 }],
      }));
      return react.createElement("div", {}, props.children);
    }),
    Source: ({
      id,
      children,
      data,
    }: {
      id?: string;
      children?: ReactNode;
      data?: { geometry?: { coordinates?: ReadonlyArray<number> } };
    }) =>
      id === "fixture-location" ? (
        <output data-testid="supplied-location">
          {JSON.stringify(data?.geometry?.coordinates)}
        </output>
      ) : (
        children
      ),
    Layer: () => null,
    Marker: (props: MarkerProps) => {
      fixture.markers.push(props);
      return null;
    },
  };
});

const webSceneComponents: WebSceneComponents = {
  platform: "web",
  Map: BrowserMap,
  Source,
  Layer,
  Marker,
};

test("terrain and camera configuration preserve the style until explicit replacement", async () => {
  let probe: Tf09Probe | null = null;
  const mounted = render(
    <Tf09Scene
      components={webSceneComponents}
      backend="maplibre-web"
      style={{ width: 400, height: 300 }}
      attach={(value) => {
        probe = value;
      }}
    />
  );
  const command = async (
    action: string,
    value?: Parameters<Tf09Probe["command"]>[1]
  ) => {
    const attached = probe;
    if (!attached) {
      throw new Error("Probe is not attached.");
    }
    let result: unknown;
    await act(async () => {
      result = await attached.command(action, value);
    });
    return result;
  };
  const initialStyle = fixture.props.mapStyle;
  expect(fixture.props.canvasContextAttributes).toEqual({
    preserveDrawingBuffer: true,
  });
  await expect(command("capture")).resolves.toEqual({
    uri: "data:image/png;base64,fixture",
  });

  await command("configure", { dem: true, terrain: true });
  expect(fixture.props.terrain).toEqual({ source: "dem", exaggeration: 2 });
  expect(fixture.props.mapStyle).toBe(initialStyle);
  const read = async () => {
    const attached = probe;
    if (!attached) {
      throw new Error("Probe is not attached.");
    }
    return attached.command("read");
  };
  expect(await read()).toMatchObject({
    idle: 0,
    committed: {
      terrain: true,
      dem: true,
      shade: true,
      projection: "mercator",
    },
  });
  if (!fixture.props.onIdle) {
    throw new Error("Renderer idle is not observed.");
  }
  fixture.props.onIdle();
  expect(await read()).toMatchObject({ idle: 1 });
  await command("configure", { dem: true, terrain: false, shade: false });
  expect(fixture.props.terrain).toBeUndefined();
  expect(fixture.props.mapStyle).toBe(initialStyle);
  await command("controlled-camera", { enabled: true });
  expect(fixture.props.mapStyle).toBe(initialStyle);

  await command("replace-style");
  const replacement = fixture.props.mapStyle;
  expect(replacement).not.toBe(initialStyle);
  expect(replacement?.name).toBe("rendering-1");
  await command("configure", { dem: true, terrain: true });
  expect(fixture.props.mapStyle).toBe(replacement);
  mounted.unmount();
  expect(probe).toBeNull();
});

test("global state starts from supported style defaults and replacement owns the null-reset default", async () => {
  const mounted = render(<GlobalStateApp />);
  expect(fixture.props).not.toHaveProperty("globalState");
  expect(fixture.props.mapStyle?.state).toEqual({
    color: { default: "#ff00ff" },
    initial: { default: 6014 },
  });

  const probe = window.__oneMapTf09;
  if (!probe) {
    throw new Error("Global-state probe is not attached.");
  }
  expect(fixture.props.canvasContextAttributes).toEqual({
    preserveDrawingBuffer: true,
  });
  await expect(probe.command("capture")).resolves.toEqual({
    uri: "data:image/png;base64,fixture",
  });
  await act(async () => {
    await probe.command("replace-style");
  });
  expect(fixture.props.mapStyle?.name).toBe("global-state-1");
  expect(fixture.props.mapStyle?.state).toEqual({
    color: { default: "#00ffff" },
    initial: { default: 6014 },
  });
  mounted.unmount();
  expect(window.__oneMapTf09).toBeUndefined();
  await expect(probe.command("capture")).rejects.toThrow("not attached");
});

test("light fixture changes supplied colors without replacing style and retains them across explicit replacement", async () => {
  let probe: Tf09Probe | null = null;
  const mounted = render(
    <Tf09Scene
      components={nativeSceneComponents}
      backend="mapbox-native"
      style={{ width: 400, height: 300 }}
      attach={(value) => {
        probe = value;
      }}
    />
  );
  const command = async (
    action: string,
    value?: Parameters<Tf09Probe["command"]>[1]
  ) => {
    const attached = probe;
    if (!attached) {
      throw new Error("Light probe is not attached.");
    }
    let result: unknown;
    await act(async () => {
      result = await attached.command(action, value);
    });
    return result;
  };
  const initialStyle = fixture.props.mapStyle;
  expect(fixture.props.light).toMatchObject({
    color: "#ffffff",
    intensity: 0.5,
  });
  for (const [color, expected] of [
    ["blue", "#0000ff"],
    ["green", "#00ff00"],
    ["white", "#ffffff"],
  ]) {
    await command("light-color", { color });
    expect(fixture.props.light).toMatchObject({
      color: expected,
      intensity: 0.25,
    });
    expect(await command("light-read")).toMatchObject({
      enabled: true,
      color: expected,
    });
    expect(fixture.props.mapStyle).toBe(initialStyle);
  }
  await command("light-color", { color: "green" });
  await command("replace-style");
  expect(fixture.props.mapStyle).not.toBe(initialStyle);
  expect(fixture.props.light?.color).toBe("#00ff00");
  await expect(command("light-color", { color: "invalid" })).rejects.toThrow(
    "known light-color"
  );
  expect(fixture.props.light?.color).toBe("#00ff00");
  mounted.unmount();
});

test.each([false, true])(
  "TF07 native=%s supplies only supported marker interaction props",
  (native) => {
    fixture.markers = [];
    const scale = vi.fn(() => null);
    const nativeOrnaments = { scaleBarEnabled: true };
    const view = render(
      <Tf07Scene
        renderLocation={() => null}
        renderNavigation={() => null}
        components={native ? nativeSceneComponents : webSceneComponents}
        nativeOrnaments={nativeOrnaments}
        renderScale={scale}
        style={{ width: 400, height: 300 }}
        renderPopup={() => null}
        markerContent={() => null}
        report={() => undefined}
        attach={() => undefined}
      />
    );
    const markers = fixture.markers.slice(-2);
    expect(markers).toHaveLength(2);
    if (native) {
      expect(markers.map(markerId)).toEqual(
        expect.arrayContaining(["tf07-live", "tf07-annotation"])
      );
      expect(fixture.props.options).toBe(nativeOrnaments);
      expect(scale).not.toHaveBeenCalled();
    } else {
      expect(scale).toHaveBeenCalledWith("metric");
    }
    for (const marker of markers) {
      expect(marker?.onClick).toBeTypeOf("function");
      for (const name of [
        "draggable",
        "onDragStart",
        "onDrag",
        "onDragEnd",
      ] as const) {
        if (native) {
          expect(marker).not.toHaveProperty(name);
        } else {
          expect(marker?.[name]).toEqual(
            name === "draggable" ? true : expect.any(Function)
          );
        }
      }
    }
    view.unmount();
  }
);

const renderTestPopup = (
  children: ReactNode,
  _onOpen: () => void,
  onClose: () => void
) => (
  <div>
    <button type="button" onClick={onClose}>
      Close application popup
    </button>
    {children}
  </div>
);

test("TF07 application popup close removes its content and teardown stays silent", () => {
  const report = vi.fn();
  const scene = () => (
    <Tf07Scene
      renderLocation={() => null}
      renderNavigation={() => null}
      components={nativeSceneComponents}
      style={{ width: 400, height: 300 }}
      renderPopup={renderTestPopup}
      markerContent={(kind) =>
        kind === "popup" ? <span>Popup child</span> : null
      }
      report={report}
      attach={() => undefined}
    />
  );
  const mounted = render(scene());
  expect(mounted.getByText("Popup child")).toBeTruthy();
  fireEvent.click(mounted.getByText("Close application popup"));
  expect(mounted.queryByText("Popup child")).toBeNull();
  expect(report).toHaveBeenCalledWith("popup-close");
  mounted.unmount();
  const closeCount = report.mock.calls.filter(isPopupCloseEvent).length;
  const second = render(scene());
  second.unmount();
  expect(report.mock.calls.filter(isPopupCloseEvent)).toHaveLength(closeCount);
});

const TestLocationButton = ({ onGeolocate }: NativeLocationButtonProps) => (
  <button
    type="button"
    onClick={() => onGeolocate?.({ lngLat: [7, 8], accuracy: 12 })}
  >
    Deliver application fix
  </button>
);

test.each(["mapbox-native", "maplibre-native", "mapbox-web", "maplibre-web"])(
  "TF08 %s configuration clears app display and native SDK puck coverage has one owner",
  async (backend) => {
    let probe: Tf08AcceptanceProbe | null = null;
    const mounted = render(
      <Tf08AcceptanceScene
        requestLocationPermission={async () => ({
          status: "granted",
          accuracy: "unknown",
        })}
        getCurrentPosition={async () => ({ lngLat: [7, 8] })}
        components={
          backend.endsWith("native")
            ? nativeSceneComponents
            : webSceneComponents
        }
        backend={backend}
        style={{ width: 400, height: 300 }}
        overlay={null}
        renderCoveragePopup={() => null}
        renderLocation={TestLocationButton}
        nativePuck={<span data-testid="raw-sdk-puck">SDK puck</span>}
        attach={(value) => {
          probe = value;
        }}
        fixtureUrl="http://fixture.invalid"
      />
    );
    const configure = async (mode: string) => {
      await act(async () => {
        await probe?.command("configure", { mode });
      });
    };
    fireEvent.click(
      mounted.getByRole("button", { name: "Deliver application fix" })
    );
    expect(mounted.getByTestId("supplied-location").textContent).toBe("[7,8]");
    await configure("coverage-base");
    if (backend.endsWith("native")) {
      expect(mounted.getByTestId("supplied-location").textContent).toBe(
        "hidden"
      );
    } else {
      expect(mounted.queryByTestId("supplied-location")).toBeNull();
    }
    await configure("coverage-puck");
    fireEvent.click(
      mounted.getByRole("button", { name: "Deliver application fix" })
    );
    if (backend.endsWith("native")) {
      expect(mounted.queryByTestId("supplied-location")).toBeNull();
      expect(mounted.getByTestId("raw-sdk-puck")).toBeTruthy();
    } else {
      expect(mounted.getByTestId("supplied-location").textContent).toBe(
        "[7,8]"
      );
    }
    await configure("coverage-base");
    if (backend.endsWith("native")) {
      expect(mounted.getByTestId("supplied-location").textContent).toBe(
        "hidden"
      );
    } else {
      expect(mounted.queryByTestId("supplied-location")).toBeNull();
    }
    mounted.unmount();
  }
);

test("TF08 screen owns overlapping position and permission requests until each completes or the scene disposes", async () => {
  let probe: Tf08AcceptanceProbe | null = null;
  const signals: Array<AbortSignal> = [];
  const completions: Array<() => void> = [];
  const getCurrentPosition = (signal?: AbortSignal) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      if (!signal) {
        throw new Error("Expected application-owned cancellation.");
      }
      signals.push(signal);
      completions.push(() => resolve({ lngLat: [1, 2] }));
      signal.addEventListener("abort", () => reject(new Error("cancelled")), {
        once: true,
      });
    });
  const mounted = render(
    <Tf08AcceptanceScene
      components={nativeSceneComponents}
      backend="mapbox-native"
      style={{ width: 400, height: 300 }}
      overlay={null}
      renderCoveragePopup={() => null}
      renderLocation={() => null}
      fixtureUrl="http://fixture.invalid"
      attach={(value) => {
        probe = value;
      }}
      getCurrentPosition={getCurrentPosition}
      requestLocationPermission={getCurrentPosition}
    />
  );
  const command = (action: string) => {
    if (!probe) {
      throw new Error("Missing scene probe.");
    }
    return probe.command(action);
  };
  const first = command("position");
  const second = command("position");
  const permission = command("permission");
  completions[0]();
  await expect(first).resolves.toMatchObject({ lngLat: [1, 2] });
  expect(signals.map(signalAborted)).toEqual([false, false, false]);
  const secondRejected = expect(second).rejects.toThrow("cancelled");
  const permissionRejected = expect(permission).rejects.toThrow("cancelled");
  mounted.unmount();
  await secondRejected;
  await permissionRejected;
  expect(signals.map(signalAborted)).toEqual([false, true, true]);
});

test.each(["position", "permission"])(
  "TF08 disposed app owner rejects late %s results from a noncancellable integration",
  async (action) => {
    let probe: Tf08AcceptanceProbe | null = null;
    let complete: (() => void) | undefined;
    const acquire = () =>
      new Promise<GeolocationPosition>((resolve) => {
        complete = () => resolve({ lngLat: [1, 2] });
      });
    const mounted = render(
      <Tf08AcceptanceScene
        components={nativeSceneComponents}
        backend="mapbox-native"
        style={{ width: 400, height: 300 }}
        overlay={null}
        renderCoveragePopup={() => null}
        renderLocation={() => null}
        fixtureUrl="http://fixture.invalid"
        attach={(value) => {
          probe = value;
        }}
        getCurrentPosition={acquire}
        requestLocationPermission={acquire}
      />
    );
    if (!probe) {
      throw new Error("Missing scene probe.");
    }
    const command = probe as Tf08AcceptanceProbe;
    const pending = command.command(action);
    const rejected = expect(pending).rejects.toThrow("owner disposed");
    mounted.unmount();
    complete?.();
    await rejected;
  }
);

test.each([false, true])(
  "TF07 native=%s activates supplied GeoJSON identity without web metadata",
  (native) => {
    const report = vi.fn();
    const view = render(
      <Tf07Scene
        components={native ? nativeSceneComponents : webSceneComponents}
        renderLocation={() => null}
        renderNavigation={() => null}
        renderPopup={() => null}
        markerContent={() => null}
        style={{ width: 400, height: 300 }}
        report={report}
        attach={() => undefined}
      />
    );
    act(() =>
      fixture.props.onClick?.({
        lngLat: [1, 2],
        point: [3, 4],
        features: [
          {
            type: "Feature",
            id: "707",
            properties: { fixture: "tf07" },
            geometry: { type: "Point", coordinates: [1, 2] },
          },
        ],
      })
    );
    expect(report).toHaveBeenCalledWith("source-click");
    expect(report).toHaveBeenCalledWith("map-click");
    view.unmount();
  }
);
