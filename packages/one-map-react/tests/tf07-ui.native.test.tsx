import { afterEach, describe, expect, jest, test } from "@jest/globals";
import type { PointAnnotation } from "@rnmapbox/maps";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type ReactModule from "react";
import {
  createContext,
  createRef,
  startTransition,
  Suspense,
  forwardRef,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useState,
} from "react";
import type {
  Component,
  ComponentProps,
  createElement,
  ReactNode,
} from "react";
import {
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { AppStateStatus, StyleProp, ViewStyle } from "react-native";

import { mapboxNativeUI } from "../src/adapters/mapbox-native/index.js";
import { maplibreNativeUI } from "../src/adapters/maplibre-native/index.js";
import { NativeMarkerOverlay } from "../src/adapters/shared-native/index.js";
import { createNativeUI } from "../src/adapters/shared-native/index.js";
import type { NativeAnnotationHostProps } from "../src/adapters/shared-native/index.js";
import {
  NativeCameraContext,
  NativeMapPresentationContext,
  withNativeMapPresentation,
} from "../src/adapters/shared/index.js";
import type { NativeMapPresentation } from "../src/adapters/shared/index.js";
import type { NativeBackend } from "../src/contracts/index.js";
import type { MapRef, Point, ViewState } from "../src/contracts/index.js";
import type { MoveEvent } from "../src/contracts/index.js";
import type { MapProps } from "../src/contracts/index.js";
import type { NativeMapInputs } from "../src/contracts/index.js";
import type { MarkerRef } from "../src/contracts/index.js";
import { MapSessionContext } from "../src/facade/index.js";
import type { MapSession, NativeAdapterLoad } from "../src/facade/index.js";
import { createNativeMapBinding } from "../src/facade/native-map.js";
import { mockMapRef } from "./map-ref-fixture.js";

const noop = (): void => {};

type FixtureSession = MapSession &
  NativeMapPresentation & { readonly viewState: ViewState | null };

const FixtureSessionProvider = ({
  value,
  children,
}: {
  readonly value: FixtureSession;
  readonly children: ReactNode;
}) => (
  <MapSessionContext.Provider value={value}>
    <NativeMapPresentationContext.Provider value={value}>
      <NativeCameraContext.Provider
        value={value.viewState ? { viewState: value.viewState } : null}
      >
        {children}
      </NativeCameraContext.Provider>
    </NativeMapPresentationContext.Provider>
  </MapSessionContext.Provider>
);

const mockRefresh = jest.fn(async () => undefined);

type MapboxAnnotationProps = ComponentProps<typeof PointAnnotation>;

jest.mock("@rnmapbox/maps", () => {
  const React = jest.requireActual<{
    readonly Component: typeof Component;
    readonly createElement: typeof createElement;
  }>("react");
  const Native = jest.requireActual<{ readonly View: typeof View }>(
    "react-native"
  );
  return {
    // RNMapbox handles native events with class methods that read this.props.
    PointAnnotation: class extends React.Component<MapboxAnnotationProps> {
      selected = false;

      refresh = mockRefresh;

      press = () => {
        this.selected = !this.selected;
        const event = {
          type: "Feature" as const,
          geometry: {
            type: "Point" as const,
            coordinates: this.props.coordinate,
          },
          properties: {
            screenPointX: 100,
            screenPointY: 200,
            ...(!this.selected && { deselectedByTap: true }),
          },
        };
        if (this.selected) {
          this.props.onSelected?.(event);
        } else {
          this.props.onDeselected?.(event);
        }
      };

      render() {
        const viewProps = {
          ...this.props,
          testID: "mapbox-annotation",
          onPress: this.press,
        };
        return React.createElement(Native.View, viewProps, this.props.children);
      }
    },
    MarkerView: () => null,
    Callout: () => null,
    Annotation: () => null,
  };
});

jest.mock("@maplibre/maplibre-react-native", () => {
  const React = jest.requireActual<typeof ReactModule>("react");
  const Native = jest.requireActual<{ readonly View: typeof View }>(
    "react-native"
  );
  return {
    Marker: (props: { readonly children: ReactNode }) =>
      React.createElement(
        Native.View,
        { ...props, testID: "native-marker-overlay" },
        props.children
      ),
    ViewAnnotation: React.forwardRef<
      { refresh: () => void },
      { readonly children: ReactNode }
    >((props, ref) => {
      React.useImperativeHandle(ref, () => ({ refresh: () => undefined }));
      return React.createElement(
        Native.View,
        { ...props, testID: "maplibre-annotation" },
        props.children
      );
    }),
    Callout: () => null,
    LayerAnnotation: () => null,
  };
});
const AnnotationHost = forwardRef<MarkerRef, NativeAnnotationHostProps>(
  ({ children }, ref) => {
    useImperativeHandle(ref, () => ({ refresh: mockRefresh }), []);
    return <View>{children}</View>;
  }
);
AnnotationHost.displayName = "AnnotationHost";
const ui = createNativeUI(AnnotationHost);

const MarkerMap = forwardRef<MapRef, NativeMapInputs>(({ children }, _ref) => (
  <>{children}</>
));
MarkerMap.displayName = "MarkerMap";
const components = {
  backend: "mapbox-native" as const,
  Source: () => null,
  Layer: () => null,
  Images: () => null,
  ...ui,
};
const { Marker: BoundMarker } = createNativeMapBinding(MarkerMap, components);
const { Marker: MapboxMarker } = createNativeMapBinding(MarkerMap, {
  ...components,
  ...mapboxNativeUI,
});

const sessionFixture = (backend: NativeBackend = "mapbox-native") => {
  const project = jest.fn(async (): Promise<Point> => [100, 200]);
  const unproject = jest.fn(
    async (point: Point) => [point[0] / 10, point[1] / 10] as const
  );
  const easeTo = jest.fn(async () => undefined);
  const lock = jest.fn((_locked: boolean) => undefined);
  // The fixture exercises UI operations only; absent MapRef methods deliberately fail.
  const map = mockMapRef({ project, unproject, easeTo });
  const attachment = { map };
  const session: FixtureSession & { readonly requestGestureLock: typeof lock } =
    {
      // A removed gesture-lock request would expose accidental drag ownership.
      requestGestureLock: lock,
      map,
      loadedAttachment: attachment,
      getLoadedAttachment: () => attachment,
      components: { ...components, backend },
      viewState: { longitude: 10, latitude: 20, zoom: 4, bearing: 0, pitch: 0 },
      overlayHostName: "fixture-control-host",
      setNativeLayout: jest.fn(),
    };
  return { session, project, unproject, easeTo, lock };
};

const deferredPoint = () => {
  let resolve: (_point: Point) => void = noop;
  let reject: (_reason: unknown) => void = noop;
  const promise = new Promise<Point>((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
};

const scaleCamera: ViewState = {
  longitude: 10,
  latitude: 20,
  zoom: 4,
  bearing: 0,
  pitch: 0,
};
interface ReplaceableMapProps extends NativeMapInputs {
  readonly attachment: MapRef;
}

const ReplaceableMarkerMap = withNativeMapPresentation(
  forwardRef<MapRef, ReplaceableMapProps & NativeAdapterLoad>((props, ref) => {
    const { attachment, onMapLoad, onMove, children } = props;
    useImperativeHandle(ref, () => attachment, [attachment]);
    return (
      <View>
        <Pressable testID="load-map" onPress={() => onMapLoad(attachment)} />
        <Pressable
          testID="move-map"
          onPress={() =>
            onMove?.({
              viewState: { ...scaleCamera, zoom: 5 },
              origin: "user",
            })
          }
        />
        {children}
      </View>
    );
  })
);
const { Map: MarkerAttachmentMap } = createNativeMapBinding<
  MapRef,
  ReplaceableMapProps
>(ReplaceableMarkerMap, components);

const scaleMapProps = jest.fn<(props: MapProps) => void>();
const ScaleMap = withNativeMapPresentation(
  forwardRef<MapRef, MapProps>((props, _ref) => {
    scaleMapProps(props);
    return <View>{props.children}</View>;
  })
);
const moveScale = (event: MoveEvent): void =>
  scaleMapProps.mock.calls.at(-1)?.[0].onMove?.(event);

const touch = (x: number, y: number, count = 1) => ({
  nativeEvent: {
    pageX: x,
    pageY: y,
    touches: Array.from({ length: count }, () => ({ pageX: x, pageY: y })),
  },
});

type FixtureTouch = ReturnType<typeof touch> & { currentTarget?: null };
type TouchPhase = "touchStart" | "touchMove" | "touchEnd" | "touchCancel";
type TouchProp =
  | "onTouchStart"
  | "onTouchMove"
  | "onTouchEnd"
  | "onTouchCancel";

interface FixtureHostProps {
  onStartShouldSetResponder?: (event: FixtureTouch) => boolean;
  onTouchStart?: (event: FixtureTouch) => void;
  onTouchMove?: (event: FixtureTouch) => void;
  onTouchEnd?: (event: FixtureTouch) => void;
  onTouchCancel?: (event: FixtureTouch) => void;
  onResponderTerminate?: (event: FixtureTouch) => void;
  onResponderTerminationRequest?: (event: FixtureTouch) => boolean;
  onResponderGrant?: (event: FixtureTouch) => void;
  style?: StyleProp<ViewStyle>;
}

const fixtureHostProps = (
  node: ReturnType<Awaited<ReturnType<typeof render>>["getByTestId"]>
): FixtureHostProps => {
  const props: FixtureHostProps = node.props;
  return props;
};

const touchProps = {
  touchStart: "onTouchStart",
  touchMove: "onTouchMove",
  touchEnd: "onTouchEnd",
  touchCancel: "onTouchCancel",
} satisfies Record<TouchPhase, TouchProp>;

// Model responder negotiation explicitly: fireEvent probes it without an event.
const beginTouch = async (
  target: ReturnType<Awaited<ReturnType<typeof render>>["getByTestId"]>,
  event: ReturnType<typeof touch>
) => {
  let node: typeof target | null = target;
  while (node && !fixtureHostProps(node).onStartShouldSetResponder) {
    node = node.parent;
  }
  await act(async () => {
    expect(
      node &&
        fixtureHostProps(node).onStartShouldSetResponder?.({
          ...event,
          currentTarget: null,
        })
    ).toBe(false);
    if (node) {
      fixtureHostProps(node).onTouchStart?.(event);
    }
  });
};

// Passive touch listeners do not require responder ownership in React Native.
const nativeTouch = async (
  target: ReturnType<Awaited<ReturnType<typeof render>>["getByTestId"]>,
  phase: TouchPhase,
  event: ReturnType<typeof touch>
) => {
  const name = touchProps[phase];
  let node: typeof target | null = target;
  while (node && !fixtureHostProps(node)[name]) {
    node = node.parent;
  }
  await act(async () => {
    if (node) {
      fixtureHostProps(node)[name]?.(event);
    }
  });
};

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  mockRefresh.mockClear();
});

const Pin = () => {
  const [label, setLabel] = useState("Initial");
  return (
    <Pressable onPress={() => setLabel("Updated")}>
      <Text>{label}</Text>
    </Pressable>
  );
};

describe("TF07 native UI composition", () => {
  test.each(["mapbox-native", "maplibre-native"] as const)(
    "%s hides only its SDK's unavailable projection and recovers on camera movement",
    async (backend) => {
      const fixture = sessionFixture(backend);
      const scene = (zoom: number) => (
        <FixtureSessionProvider
          value={{ ...fixture.session, viewState: { ...scaleCamera, zoom } }}
        >
          <NativeMarkerOverlay
            lngLat={[10, 20]}
            anchor="center"
            offset={[0, 0]}
          >
            <Text>Content</Text>
          </NativeMarkerOverlay>
        </FixtureSessionProvider>
      );
      const view = await render(scene(4));
      const host = () => view.getByTestId("native-marker-overlay");
      expect(StyleSheet.flatten(fixtureHostProps(host()).style).opacity).toBe(
        1
      );
      fixture.project.mockResolvedValue([-1, -1]);
      await view.rerender(scene(5));
      await waitFor(() =>
        expect(StyleSheet.flatten(fixtureHostProps(host()).style).opacity).toBe(
          backend === "mapbox-native" ? 0 : 1
        )
      );
      expect(host().props.pointerEvents).toBe(
        backend === "mapbox-native" ? "none" : "auto"
      );
      fixture.project.mockResolvedValue([150, 260]);
      await view.rerender(scene(6));
      await waitFor(() =>
        expect(
          StyleSheet.flatten(fixtureHostProps(host()).style)
        ).toMatchObject({
          opacity: 1,
          left: 150,
          top: 260,
        })
      );
      await view.unmount();
    }
  );

  test("live overlay follows measured anchors, offsets, camera movement, and viewport layout", async () => {
    const fixture = sessionFixture();
    const scene = (
      offset: Point,
      layout?: { width: number; height: number },
      observed = scaleCamera
    ) => (
      <FixtureSessionProvider
        value={{
          ...fixture.session,
          nativeLayout: layout,
          viewState: observed,
        }}
      >
        <NativeMarkerOverlay
          lngLat={[10, 20]}
          anchor="bottom-right"
          offset={offset}
        >
          <Text>Content</Text>
        </NativeMarkerOverlay>
      </FixtureSessionProvider>
    );
    const view = await render(scene([24, -12]));
    const host = () => view.getByTestId("native-marker-overlay");
    await fireEvent(host(), "layout", {
      nativeEvent: { layout: { width: 40, height: 20, x: 0, y: 0 } },
    });
    await waitFor(() =>
      expect(StyleSheet.flatten(fixtureHostProps(host()).style)).toMatchObject({
        left: 84,
        top: 168,
        opacity: 1,
      })
    );
    await view.rerender(scene([0, 0]));
    expect(StyleSheet.flatten(fixtureHostProps(host()).style)).toMatchObject({
      left: 60,
      top: 180,
    });
    fixture.project.mockResolvedValue([150, 260]);
    await view.rerender(scene([0, 0], undefined, { ...scaleCamera, zoom: 10 }));
    await waitFor(() =>
      expect(StyleSheet.flatten(fixtureHostProps(host()).style)).toMatchObject({
        left: 110,
        top: 240,
      })
    );
    fixture.project.mockResolvedValue([170, 280]);
    await view.rerender(scene([0, 0], { width: 300, height: 400 }));
    await waitFor(() =>
      expect(StyleSheet.flatten(fixtureHostProps(host()).style)).toMatchObject({
        left: 130,
        top: 260,
      })
    );
  });

  test("live overlay publishes completed projections while camera changes keep arriving", async () => {
    const fixture = sessionFixture();
    const first = deferredPoint();
    const second = deferredPoint();
    const third = deferredPoint();
    fixture.project
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(third.promise);
    const scene = (zoom: number) => (
      <FixtureSessionProvider
        value={{ ...fixture.session, viewState: { ...scaleCamera, zoom } }}
      >
        <NativeMarkerOverlay lngLat={[10, 20]} anchor="center" offset={[0, 0]}>
          <Text>Content</Text>
        </NativeMarkerOverlay>
      </FixtureSessionProvider>
    );
    const view = await render(scene(4));
    const style = () =>
      StyleSheet.flatten(
        fixtureHostProps(view.getByTestId("native-marker-overlay")).style
      );
    await view.rerender(scene(5));
    await view.rerender(scene(6));
    await act(async () => first.resolve([110, 210]));
    expect(style()).toMatchObject({ left: 110, top: 210, opacity: 1 });
    expect(fixture.project).toHaveBeenCalledTimes(2);

    await view.rerender(scene(7));
    await view.rerender(scene(8));
    expect(fixture.project).toHaveBeenCalledTimes(2);
    await act(async () => second.resolve([120, 220]));
    expect(style()).toMatchObject({ left: 120, top: 220, opacity: 1 });
    expect(fixture.project).toHaveBeenCalledTimes(3);

    await act(async () => third.resolve([130, 230]));
    expect(style()).toMatchObject({ left: 130, top: 230, opacity: 1 });
    expect(fixture.project).toHaveBeenCalledTimes(3);
  });

  test("live overlay discards projection results from earlier coordinates and after unmount", async () => {
    const fixture = sessionFixture();
    const old = deferredPoint();
    fixture.project.mockReturnValueOnce(old.promise);
    const error = jest.fn();
    const scene = (longitude: number, zoom = 4) => (
      <FixtureSessionProvider
        value={{ ...fixture.session, viewState: { ...scaleCamera, zoom } }}
      >
        <NativeMarkerOverlay
          lngLat={[longitude, 20]}
          anchor="center"
          offset={[0, 0]}
          onProjectionError={error}
        >
          <Text>Content</Text>
        </NativeMarkerOverlay>
      </FixtureSessionProvider>
    );
    const view = await render(scene(10));
    await view.rerender(scene(10, 5));
    await view.rerender(scene(11, 5));
    expect(fixture.project.mock.calls).toEqual([[[10, 20]], [[11, 20]]]);
    await waitFor(() =>
      expect(
        StyleSheet.flatten(
          fixtureHostProps(view.getByTestId("native-marker-overlay")).style
        )
      ).toMatchObject({ left: 100, top: 200 })
    );
    await act(async () => old.resolve([999, 999]));
    expect(
      StyleSheet.flatten(
        fixtureHostProps(view.getByTestId("native-marker-overlay")).style
      )
    ).toMatchObject({ left: 100, top: 200 });
    expect(fixture.project).toHaveBeenCalledTimes(2);

    const late = deferredPoint();
    fixture.project.mockReturnValueOnce(late.promise);
    await view.rerender(scene(12));
    await view.rerender(scene(12, 6));
    await view.unmount();
    await act(async () => late.reject(new Error("Detached")));
    expect(error).not.toHaveBeenCalled();
    expect(fixture.project).toHaveBeenCalledTimes(3);
  });

  test("live overlay hides between attachments and discards old projections without a camera change", async () => {
    const first = sessionFixture();
    const intermediate = sessionFixture();
    const replacement = sessionFixture();
    const firstInitial = deferredPoint();
    const firstPending = deferredPoint();
    const intermediatePending = deferredPoint();
    first.project
      .mockReturnValueOnce(firstInitial.promise)
      .mockReturnValueOnce(firstPending.promise);
    intermediate.project.mockReturnValueOnce(intermediatePending.promise);
    replacement.project.mockResolvedValueOnce([130, 230]);
    const error = jest.fn();
    const marker = (
      <NativeMarkerOverlay
        lngLat={[10, 20]}
        anchor="center"
        offset={[0, 0]}
        onProjectionError={error}
      >
        <Text>Content</Text>
      </NativeMarkerOverlay>
    );
    const originalRef = jest.fn<(map: MapRef | null) => void>();
    const replacementRef = jest.fn<(map: MapRef | null) => void>();
    const scene = (attachment: MapRef, ref = replacementRef) => (
      <MarkerAttachmentMap
        attachment={attachment}
        ref={ref}
        mapStyle="fixture-style"
      >
        {marker}
      </MarkerAttachmentMap>
    );
    const view = await render(scene(first.session.map, originalRef));
    const host = () => view.getByTestId("native-marker-overlay");
    const style = () => StyleSheet.flatten(fixtureHostProps(host()).style);
    const load = () => fireEvent.press(view.getByTestId("load-map"));
    await load();
    await view.rerender(scene(first.session.map));
    await act(async () => firstInitial.resolve([100, 200]));
    expect(style()).toMatchObject({ left: 100, top: 200, opacity: 1 });
    expect(first.project).toHaveBeenCalledTimes(1);

    await fireEvent.press(view.getByTestId("move-map"));
    expect(first.project).toHaveBeenCalledTimes(2);

    await view.rerender(scene(intermediate.session.map));
    expect(style().opacity).toBe(0);
    expect(host().props.pointerEvents).toBe("none");
    expect(intermediate.project).not.toHaveBeenCalled();
    await load();
    expect(intermediate.project).toHaveBeenCalledWith([10, 20]);
    expect(style().opacity).toBe(0);
    expect(host().props.pointerEvents).toBe("none");

    await view.rerender(scene(replacement.session.map));
    await load();
    expect(replacement.project).toHaveBeenCalledWith([10, 20]);
    await act(async () => {
      firstPending.resolve([999, 999]);
      intermediatePending.reject(new Error("Detached"));
    });
    expect(error).not.toHaveBeenCalled();
    expect(style()).toMatchObject({ left: 130, top: 230, opacity: 1 });
    expect(host().props.pointerEvents).toBe("auto");
  });

  test("live overlay resumes projection when Suspense reveals its map", async () => {
    const fixture = sessionFixture();
    const suspended = deferredPoint();
    const old = deferredPoint();
    const fresh = deferredPoint();
    const MaybeSuspend = ({ hidden }: { readonly hidden: boolean }) => {
      if (hidden) {
        throw suspended.promise;
      }
      return null;
    };
    const marker = (
      <NativeMarkerOverlay lngLat={[10, 20]} anchor="center" offset={[0, 0]}>
        <Text>Content</Text>
      </NativeMarkerOverlay>
    );
    const scene = (hidden: boolean) => (
      <Suspense fallback={<Text>Loading</Text>}>
        <MarkerAttachmentMap
          attachment={fixture.session.map}
          mapStyle="fixture-style"
        >
          {marker}
          <MaybeSuspend hidden={hidden} />
        </MarkerAttachmentMap>
      </Suspense>
    );
    const view = await render(scene(false));
    const host = () => view.getByTestId("native-marker-overlay");
    const style = () => StyleSheet.flatten(fixtureHostProps(host()).style);
    await fireEvent.press(view.getByTestId("load-map"));
    expect(style().opacity).toBe(1);

    fixture.project
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(fresh.promise);
    await fireEvent.press(view.getByTestId("move-map"));
    await view.rerender(scene(true));
    expect(view.getByText("Loading")).toBeTruthy();

    await view.rerender(scene(false));
    await act(async () => old.resolve([999, 999]));
    expect(fixture.project).toHaveBeenCalledTimes(3);
    expect(style().opacity).toBe(0);

    await act(async () => fresh.resolve([140, 240]));
    expect(style()).toMatchObject({ left: 140, top: 240, opacity: 1 });
  });

  test("live overlay follows observed cameras under an unchanged controlled target", async () => {
    const fixture = sessionFixture();
    const error = jest.fn();
    const view = await render(
      <MapSessionContext.Provider value={fixture.session}>
        <ScaleMap
          mapStyle={{ version: 8, sources: {}, layers: [] }}
          initialViewState={scaleCamera}
          viewState={scaleCamera}
        >
          <NativeMarkerOverlay
            lngLat={[10, 20]}
            anchor="top-left"
            offset={[0, 0]}
            onProjectionError={error}
          >
            <Text>Observed position</Text>
          </NativeMarkerOverlay>
        </ScaleMap>
      </MapSessionContext.Provider>
    );
    fixture.project.mockResolvedValueOnce([120, 220]);
    await act(async () =>
      moveScale({ viewState: { ...scaleCamera, zoom: 5 }, origin: "user" })
    );
    const host = () => view.getByTestId("native-marker-overlay");
    expect(StyleSheet.flatten(fixtureHostProps(host()).style)).toMatchObject({
      left: 120,
      top: 220,
    });
    fixture.project.mockResolvedValueOnce([150, 250]);
    await act(async () =>
      scaleMapProps.mock.calls.at(-1)?.[0].onMoveEnd?.({
        viewState: { ...scaleCamera, zoom: 6 },
        origin: "unknown",
      })
    );
    expect(StyleSheet.flatten(fixtureHostProps(host()).style)).toMatchObject({
      left: 150,
      top: 250,
    });
    expect(error).not.toHaveBeenCalled();
    await view.unmount();
  });

  test("native markers preserve nested providers, child state, and lifetime", async () => {
    const fixture = sessionFixture();
    const theme = createContext("outside");
    const mounted = jest.fn<() => void>();
    const released = jest.fn<() => void>();
    const Consumer = () => {
      const value = useContext(theme);
      const [count, setCount] = useState(0);
      useLayoutEffect(() => {
        mounted();
        return released;
      }, []);
      return (
        <Pressable testID="context-child" onPress={() => setCount(count + 1)}>
          <Text>{`${value}:${count}`}</Text>
        </Pressable>
      );
    };
    const tree = (value: string) => (
      <FixtureSessionProvider value={fixture.session}>
        <theme.Provider value={value}>
          <ui.Marker longitude={10} latitude={20} anchor="center">
            <Consumer />
          </ui.Marker>
        </theme.Provider>
      </FixtureSessionProvider>
    );
    const view = await render(tree("inside"));
    expect(view.getByText("inside:0")).toBeTruthy();
    await fireEvent.press(view.getByTestId("context-child"));
    await view.rerender(tree("updated"));
    expect(view.getByText("updated:1")).toBeTruthy();
    expect(mounted).toHaveBeenCalledTimes(1);
    await view.unmount();
    expect(released).toHaveBeenCalledTimes(1);
  });

  test.each(["view", "annotation"] as const)(
    "native %s markers reject dragging and every supplied drag callback",
    async (renderMode) => {
      for (const request of [
        { draggable: true },
        { onDragStart: jest.fn() },
        { draggable: false, onDrag: jest.fn() },
        { onDragEnd: jest.fn() },
      ]) {
        const fixture = sessionFixture();
        await expect(
          render(
            <FixtureSessionProvider value={fixture.session}>
              <ui.Marker
                longitude={10}
                latitude={20}
                anchor="bottom"
                renderMode={renderMode}
                {...request}
              />
            </FixtureSessionProvider>
          )
        ).rejects.toThrow("Native Marker does not support dragging");
      }
    }
  );

  test("native markers reject nonfinite coordinates and offsets before wrapper dispatch", async () => {
    const fixture = sessionFixture();
    await expect(
      render(
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker longitude={Number.NaN} latitude={20} anchor="bottom" />
        </FixtureSessionProvider>
      )
    ).rejects.toThrow("coordinate");
    await expect(
      render(
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker
            longitude={10}
            latitude={20}
            anchor="bottom"
            offset={[Number.POSITIVE_INFINITY, 0]}
          />
        </FixtureSessionProvider>
      )
    ).rejects.toThrow("map point");
  });

  test("child scroll handoff keeps SDK gestures unchanged", async () => {
    const fixture = sessionFixture();
    const view = await render(
      <FixtureSessionProvider value={fixture.session}>
        <ui.Marker
          longitude={10}
          latitude={20}
          anchor="center"
          onClick={jest.fn()}
        >
          <View testID="child-scroll" />
        </ui.Marker>
      </FixtureSessionProvider>
    );
    const child = view.getByTestId("child-scroll");
    await nativeTouch(child, "touchStart", touch(5, 8));
    expect(fixture.lock).not.toHaveBeenCalled();
    await beginTouch(child, touch(5, 8));
    await fireEvent(child, "responderTerminate", touch(5, 8));
    expect(fixture.lock).not.toHaveBeenCalledWith(false);
    await nativeTouch(child, "touchEnd", touch(5, 18, 0));
    expect(fixture.lock).not.toHaveBeenCalled();
  });

  test("null negotiation target does not treat overflowing page layout as marker child content", async () => {
    jest.useFakeTimers();
    const fixture = sessionFixture();
    const clicked = jest.fn();
    const view = await render(
      <FixtureSessionProvider value={fixture.session}>
        <ui.Marker
          longitude={10}
          latitude={20}
          anchor="center"
          onClick={clicked}
          {...{ hostProps: { testID: "label-marker" } }}
        >
          <Text>Label</Text>
        </ui.Marker>
      </FixtureSessionProvider>
    );
    const page = {
      clientHeight: 874,
      scrollHeight: 908,
      clientWidth: 402,
      scrollWidth: 402,
      parentElement: null,
    };
    const host = {
      clientHeight: 82,
      scrollHeight: 82,
      clientWidth: 137,
      scrollWidth: 137,
      parentElement: page,
    };
    const event = {
      ...touch(5, 8),
      currentTarget: host,
      target: {
        clientHeight: 17,
        scrollHeight: 17,
        clientWidth: 121,
        scrollWidth: 121,
        parentElement: host,
      },
    };
    await beginTouch(view.getByTestId("label-marker"), event);
    await act(async () => jest.advanceTimersByTime(500));
    await nativeTouch(
      view.getByTestId("label-marker"),
      "touchEnd",
      touch(5, 8, 0)
    );
    expect(fixture.lock).not.toHaveBeenCalled();
    expect(clicked).toHaveBeenCalledTimes(1);
    await view.unmount();
    expect(fixture.lock).not.toHaveBeenCalled();
  });

  test.each(["vertical", "horizontal"])(
    "%s scrollable descendants keep stationary long touches without marker activation",
    async (direction) => {
      jest.useFakeTimers();
      const fixture = sessionFixture();
      const clicked = jest.fn();
      const view = await render(
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker
            longitude={10}
            latitude={20}
            anchor="center"
            onClick={clicked}
            {...{ hostProps: { testID: "scroll-marker" } }}
          >
            <Text>Child rows</Text>
          </ui.Marker>
        </FixtureSessionProvider>
      );
      const host = {
        clientHeight: 82,
        scrollHeight: 82,
        clientWidth: 120,
        scrollWidth: 120,
        parentElement: null,
      };
      const scroll = {
        clientHeight: 32,
        scrollHeight: direction === "vertical" ? 68 : 32,
        clientWidth: 120,
        scrollWidth: direction === "horizontal" ? 240 : 120,
        parentElement: host,
      };
      const event = {
        ...touch(5, 8),
        currentTarget: host,
        target: {
          clientHeight: 17,
          scrollHeight: 17,
          clientWidth: 50,
          scrollWidth: 50,
          parentElement: scroll,
        },
      };
      const marker = view.getByTestId("scroll-marker");
      await beginTouch(marker, event);
      await act(async () => jest.advanceTimersByTime(700));
      await nativeTouch(marker, "touchEnd", touch(5, 8, 0));
      expect(fixture.lock).not.toHaveBeenCalled();
      expect(clicked).not.toHaveBeenCalled();
    }
  );

  test("Android child buttons and ordinary marker touches keep SDK gesture ownership", async () => {
    const platform = jest.replaceProperty(Platform, "OS", "android");
    jest.useFakeTimers();
    try {
      const fixture = sessionFixture();
      const pressed = jest.fn();
      const clicked = jest.fn();
      const view = await render(
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker
            longitude={10}
            latitude={20}
            anchor="center"
            onClick={clicked}
            {...{ hostProps: { testID: "android-marker" } }}
          >
            <Pressable testID="android-child" onPress={pressed}>
              <Text>Child</Text>
            </Pressable>
          </ui.Marker>
        </FixtureSessionProvider>
      );
      const child = view.getByTestId("android-child");
      await nativeTouch(child, "touchStart", touch(5, 8));
      expect(fixture.lock).not.toHaveBeenCalled();
      await fireEvent.press(child);
      expect(pressed).toHaveBeenCalledTimes(1);
      await nativeTouch(child, "touchEnd", touch(5, 8, 0));
      expect(clicked).not.toHaveBeenCalled();
      await beginTouch(view.getByTestId("android-marker"), touch(5, 8));
      await act(async () => jest.advanceTimersByTime(500));
      expect(fixture.lock).not.toHaveBeenCalled();
      await nativeTouch(
        view.getByTestId("android-marker"),
        "touchEnd",
        touch(5, 8, 0)
      );
      expect(clicked).toHaveBeenCalledTimes(1);
      await view.unmount();
      expect(fixture.lock).not.toHaveBeenCalled();
    } finally {
      platform.restore();
    }
  });

  test.each(["touchCancel", "multiple-touch", "unmount"])(
    "%s leaves map gestures unchanged after child interaction",
    async (ending) => {
      const fixture = sessionFixture();
      const view = await render(
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker
            longitude={10}
            latitude={20}
            anchor="center"
            onClick={jest.fn()}
          >
            <View testID="child" />
          </ui.Marker>
        </FixtureSessionProvider>
      );
      const child = view.getByTestId("child");
      await nativeTouch(child, "touchStart", touch(1, 2));
      if (ending === "unmount") {
        await view.unmount();
      } else if (ending === "multiple-touch") {
        await nativeTouch(child, "touchStart", touch(1, 2, 2));
      } else {
        await nativeTouch(child, "touchCancel", touch(1, 2));
      }
      expect(fixture.lock).not.toHaveBeenCalled();
    }
  );

  test("RNMapbox annotation anchors measured content within its offset padding", async () => {
    const view = await render(
      <mapboxNativeUI.Marker
        longitude={10}
        latitude={20}
        anchor="top-right"
        offset={[10, -15]}
        renderMode="annotation"
      >
        <Text>Annotation content</Text>
      </mapboxNativeUI.Marker>
    );
    const annotation = () => view.getByTestId("mapbox-annotation");
    expect(annotation().props.anchor).toEqual({ x: 0.5, y: 0.5 });

    const [content] = annotation().queryAll(
      (node) => typeof node.props.onLayout === "function"
    );
    if (!content) {
      throw new Error("Expected a measured annotation view.");
    }
    await fireEvent(content, "layout", {
      nativeEvent: { layout: { width: 30, height: 45, x: 0, y: 0 } },
    });
    expect(annotation().props.anchor).toEqual({ x: 0.8, y: 0.2 });
  });

  test("RNMapbox annotation keeps its child when tapped with and without a click handler", async () => {
    const { session } = sessionFixture();
    const ref = createRef<MarkerRef>();
    const clicked = jest.fn(async () => {
      await Promise.resolve();
      await ref.current?.refresh();
    });
    const tree = (onClick?: () => void) => (
      <FixtureSessionProvider value={session}>
        <MapboxMarker
          ref={ref}
          longitude={10}
          latitude={20}
          renderMode="annotation"
          onClick={onClick}
        >
          <Pin />
        </MapboxMarker>
      </FixtureSessionProvider>
    );
    const view = await render(tree());
    const annotation = () => view.getByTestId("mapbox-annotation");
    await fireEvent.press(view.getByText("Initial"));
    await fireEvent.press(annotation());
    expect(view.getByText("Updated")).toBeTruthy();
    expect(annotation().props.onSelected).toBeUndefined();
    expect(annotation().props.onDeselected).toBeUndefined();

    const clickAndRefresh = () => {
      void clicked();
    };
    await view.rerender(tree(clickAndRefresh));
    await fireEvent.press(annotation());
    expect(clicked).toHaveBeenCalledTimes(1);
    await fireEvent.press(annotation());
    expect(clicked).toHaveBeenCalledTimes(2);
    expect(view.getByText("Updated")).toBeTruthy();
    await expect(clicked.mock.results[1]?.value).resolves.toBeUndefined();
    expect(mockRefresh).toHaveBeenCalledTimes(2);

    // Map taps and selection moving to another annotation also deselect this one.
    await fireEvent(annotation(), "deselected", { properties: {} });
    await fireEvent(annotation(), "deselected", {
      properties: { deselectAnnotationOnMapTap: true },
    });
    expect(clicked).toHaveBeenCalledTimes(2);
    await view.rerender(tree());
    await fireEvent.press(annotation());
    expect(clicked).toHaveBeenCalledTimes(2);
    expect(view.getByText("Updated")).toBeTruthy();
  });

  test.each(["ios", "android"] as const)(
    "Mapbox %s annotation reports consecutive taps and retains refresh",
    async (os) => {
      const platform = jest.replaceProperty(Platform, "OS", os);
      try {
        const fixture = sessionFixture();
        const clicked = jest.fn();
        const ref = createRef<MarkerRef>();
        const view = await render(
          <FixtureSessionProvider value={fixture.session}>
            <mapboxNativeUI.Marker
              ref={ref}
              longitude={10}
              latitude={20}
              anchor="bottom"
              renderMode="annotation"
              onClick={clicked}
            />
          </FixtureSessionProvider>
        );
        await fireEvent.press(view.getByTestId("mapbox-annotation"));
        await fireEvent.press(view.getByTestId("mapbox-annotation"));
        expect(clicked).toHaveBeenCalledTimes(2);
        expect(clicked).toHaveBeenLastCalledWith(
          os === "android"
            ? { lngLat: [10, 20], point: [100, 200] }
            : { lngLat: [10, 20] }
        );

        expect(
          view.getByTestId("mapbox-annotation").props.draggable
        ).toBeUndefined();
        expect(
          view.getByTestId("mapbox-annotation").props.onDragEnd
        ).toBeUndefined();
        await expect(ref.current?.refresh()).resolves.toBeUndefined();
        await fireEvent.press(view.getByTestId("mapbox-annotation"));
        expect(clicked).toHaveBeenCalledTimes(3);
        await view.unmount();
      } finally {
        platform.restore();
      }
    }
  );

  test("MapLibre live and annotation activation each notify once", async () => {
    const fixture = sessionFixture("maplibre-native");
    const clicked = jest.fn();
    const stopPropagation = jest.fn();
    const event = {
      nativeEvent: { lngLat: [10, 20], point: [100, 200] },
      stopPropagation,
    };
    const marker = await render(
      <FixtureSessionProvider value={fixture.session}>
        <maplibreNativeUI.Marker
          longitude={10}
          latitude={20}
          anchor="bottom"
          onClick={clicked}
          {...{ hostProps: { testID: "live-content" } }}
        />
      </FixtureSessionProvider>
    );
    const content = marker.getByTestId("live-content");
    await beginTouch(content, touch(5, 8));
    await nativeTouch(content, "touchEnd", touch(5, 8, 0));
    expect(stopPropagation).not.toHaveBeenCalled();
    expect(clicked).toHaveBeenCalledTimes(1);
    await marker.unmount();
    const annotation = await render(
      <FixtureSessionProvider value={fixture.session}>
        <maplibreNativeUI.Marker
          longitude={10}
          latitude={20}
          anchor="bottom"
          renderMode="annotation"
          onClick={clicked}
        />
      </FixtureSessionProvider>
    );
    await fireEvent(
      annotation.getByTestId("maplibre-annotation"),
      "press",
      event
    );
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(clicked).toHaveBeenCalledTimes(2);
    expect(clicked).toHaveBeenCalledWith({
      lngLat: [10, 20],
      point: [100, 200],
    });
    await annotation.unmount();
  });

  test.each([
    { renderMode: "view", change: "replace" },
    { renderMode: "annotation", change: "replace" },
    { renderMode: "annotation", change: "remove" },
  ] as const)(
    "$renderMode activation keeps its callback during a suspended $change update",
    async ({ renderMode, change }) => {
      const fixture = sessionFixture();
      const committed = jest.fn();
      const abandoned = jest.fn();
      const nextCallback = change === "remove" ? undefined : abandoned;
      const pending = new Promise<never>(() => {});
      let suspend = noop;
      const Pending = ({ enabled }: { readonly enabled: boolean }) => {
        if (enabled) {
          throw pending;
        }
        return null;
      };
      const Screen = () => {
        const [enabled, setEnabled] = useState(false);
        useLayoutEffect(() => {
          suspend = () => startTransition(() => setEnabled(true));
        }, []);
        return (
          <Suspense fallback={<Text>Pending</Text>}>
            <mapboxNativeUI.Marker
              longitude={10}
              latitude={20}
              anchor="bottom"
              renderMode={renderMode}
              onClick={enabled ? nextCallback : committed}
              {...{ hostProps: { testID: "committed-marker" } }}
            />
            <Pending enabled={enabled} />
          </Suspense>
        );
      };
      const view = await render(
        <FixtureSessionProvider value={fixture.session}>
          <Screen />
        </FixtureSessionProvider>
      );
      await act(async () => suspend());
      if (renderMode === "annotation") {
        await fireEvent.press(view.getByTestId("mapbox-annotation"));
      } else {
        const marker = view.getByTestId("committed-marker");
        await beginTouch(marker, touch(0, 0));
        await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
      }
      expect(committed).toHaveBeenCalledTimes(1);
      expect(abandoned).not.toHaveBeenCalled();
      await view.unmount();
    }
  );

  test("marker activation composes host callbacks after its own touch handling", async () => {
    const fixture = sessionFixture();
    const order: Array<string> = [];
    const view = await render(
      <FixtureSessionProvider value={fixture.session}>
        <ui.Marker
          longitude={10}
          latitude={20}
          anchor="bottom"
          onClick={() => order.push("click")}
          {...{
            hostProps: {
              testID: "composed-marker",
              onStartShouldSetResponder: () => {
                order.push("negotiate");
                return false;
              },
              onTouchStart: () => order.push("start"),
              onTouchMove: () => order.push("move"),
              onTouchEnd: () => order.push("end"),
              onResponderTerminate: () => order.push("terminate"),
              onTouchCancel: () => order.push("cancel"),
            },
          }}
        />
      </FixtureSessionProvider>
    );
    const marker = view.getByTestId("composed-marker");
    await beginTouch(marker, touch(0, 0));
    await nativeTouch(marker, "touchMove", touch(1, 1));
    await nativeTouch(marker, "touchEnd", touch(1, 1, 0));
    await act(async () =>
      fixtureHostProps(marker).onResponderTerminate?.(touch(1, 1))
    );
    await nativeTouch(marker, "touchCancel", touch(1, 1));
    expect(order).toEqual([
      "negotiate",
      "start",
      "move",
      "click",
      "end",
      "terminate",
      "cancel",
    ]);
    expect(fixture.lock).not.toHaveBeenCalled();
  });

  test.each([
    "movement",
    "second-contact",
    "touchCancel",
    "responderTerminate",
  ])(
    "%s cancels live activation without projection or gesture changes",
    async (ending) => {
      jest.useFakeTimers();
      const fixture = sessionFixture();
      const clicked = jest.fn();
      const view = await render(
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker
            longitude={10}
            latitude={20}
            anchor="bottom"
            onClick={clicked}
            {...{ hostProps: { testID: "activation" } }}
          />
        </FixtureSessionProvider>
      );
      const projectionCount = fixture.project.mock.calls.length;
      const marker = view.getByTestId("activation");
      await beginTouch(marker, touch(0, 0));
      if (ending === "movement") {
        await nativeTouch(marker, "touchMove", touch(20, 0));
      } else if (ending === "second-contact") {
        await nativeTouch(marker, "touchStart", touch(0, 0, 2));
      } else if (ending === "touchCancel") {
        await nativeTouch(marker, "touchCancel", touch(0, 0));
      } else {
        await act(async () =>
          fixtureHostProps(marker).onResponderTerminate?.(touch(0, 0))
        );
      }
      await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
      await act(async () => jest.advanceTimersByTime(1000));
      expect(clicked).not.toHaveBeenCalled();
      expect(fixture.project).toHaveBeenCalledTimes(projectionCount);
      expect(fixture.unproject).not.toHaveBeenCalled();
      expect(fixture.lock).not.toHaveBeenCalled();
      await beginTouch(marker, touch(0, 0));
      await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
      expect(clicked).toHaveBeenCalledTimes(1);
    }
  );

  test("background cancellation blocks transformed touches until a fresh foreground contact", async () => {
    const fixture = sessionFixture();
    const clicked = jest.fn();
    let change: (state: AppStateStatus) => void = noop;
    const remove = jest.fn();
    const subscription = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, callback) => {
        change = callback;
        return { remove };
      });
    subscription.mockClear();
    try {
      const view = await render(
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker
            longitude={10}
            latitude={20}
            anchor="bottom"
            onClick={clicked}
            {...{ hostProps: { testID: "activation" } }}
          />
        </FixtureSessionProvider>
      );
      const projectionCount = fixture.project.mock.calls.length;
      const marker = view.getByTestId("activation");
      await beginTouch(marker, touch(0, 0));
      await act(async () => change("background"));
      await nativeTouch(marker, "touchEnd", touch(-400, 5000, 0));
      await beginTouch(marker, touch(0, 0));
      await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
      await act(async () => change("active"));
      await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
      expect(clicked).not.toHaveBeenCalled();
      await beginTouch(marker, touch(0, 0));
      await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
      expect(clicked).toHaveBeenCalledTimes(1);
      await view.unmount();
      expect(remove).toHaveBeenCalledTimes(1);
      expect(fixture.project).toHaveBeenCalledTimes(projectionCount);
      expect(fixture.unproject).not.toHaveBeenCalled();
      expect(fixture.lock).not.toHaveBeenCalled();
    } finally {
      subscription.mockRestore();
    }
  });

  test("making the default live marker mode explicit preserves a pending tap", async () => {
    const fixture = sessionFixture();
    const clicked = jest.fn();
    const tree = (renderMode?: "view") => (
      <FixtureSessionProvider value={fixture.session}>
        <BoundMarker
          longitude={10}
          latitude={20}
          renderMode={renderMode}
          onClick={clicked}
        >
          <Text testID="activation">Marker</Text>
        </BoundMarker>
      </FixtureSessionProvider>
    );
    const view = await render(tree());
    await beginTouch(view.getByTestId("activation"), touch(0, 0));
    await view.rerender(tree("view"));
    await nativeTouch(
      view.getByTestId("activation"),
      "touchEnd",
      touch(0, 0, 0)
    );
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  test("coordinate and mode changes cancel pending activation and detached handlers stay silent", async () => {
    const fixture = sessionFixture();
    const first = jest.fn();
    const latest = jest.fn();
    const tree = (longitude: number, renderMode?: "view" | "annotation") => (
      <FixtureSessionProvider value={fixture.session}>
        <ui.Marker
          longitude={longitude}
          latitude={20}
          anchor="bottom"
          renderMode={renderMode}
          onClick={longitude === 10 ? first : latest}
          {...{ hostProps: { testID: "activation" } }}
        />
      </FixtureSessionProvider>
    );
    const view = await render(tree(10));
    let marker = view.getByTestId("activation");
    await beginTouch(marker, touch(0, 0));
    await view.rerender(tree(30));
    marker = view.getByTestId("activation");
    await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
    expect(first).not.toHaveBeenCalled();
    expect(latest).not.toHaveBeenCalled();
    await beginTouch(marker, touch(0, 0));
    await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
    expect(latest).toHaveBeenCalledWith({ lngLat: [30, 20] });
    await beginTouch(marker, touch(0, 0));
    const end = fixtureHostProps(marker).onTouchEnd;
    await view.rerender(tree(30, "annotation"));
    await act(async () => end?.(touch(0, 0, 0)));
    expect(latest).toHaveBeenCalledTimes(1);
    await view.rerender(tree(30));
    marker = view.getByTestId("activation");
    await beginTouch(marker, touch(0, 0));
    const detachedEnd = fixtureHostProps(marker).onTouchEnd;
    const projectionCount = fixture.project.mock.calls.length;
    await view.unmount();
    await act(async () => detachedEnd?.(touch(0, 0, 0)));
    expect(latest).toHaveBeenCalledTimes(1);
    expect(fixture.project).toHaveBeenCalledTimes(projectionCount);
    expect(fixture.unproject).not.toHaveBeenCalled();
    expect(fixture.lock).not.toHaveBeenCalled();
  });

  test("annotation refresh delegates, live refresh resolves without work", async () => {
    const fixture = sessionFixture();
    const ref = createRef<MarkerRef>();
    const view = await render(
      <FixtureSessionProvider value={fixture.session}>
        <ui.Marker
          longitude={10}
          latitude={20}
          anchor="bottom"
          ref={ref}
          renderMode="annotation"
        />
      </FixtureSessionProvider>
    );
    await ref.current?.refresh();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    await view.unmount();
    await render(
      <FixtureSessionProvider value={fixture.session}>
        <ui.Marker longitude={10} latitude={20} anchor="bottom" ref={ref} />
      </FixtureSessionProvider>
    );
    await ref.current?.refresh();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  test("onResponderTerminationRequest honors hostProps and defaults to true on active live markers", async () => {
    const fixture = sessionFixture();
    const defaultView = await render(
      <FixtureSessionProvider value={fixture.session}>
        <ui.Marker
          longitude={10}
          latitude={20}
          anchor="bottom"
          onClick={jest.fn()}
          {...{ hostProps: { testID: "default-term" } }}
        />
      </FixtureSessionProvider>
    );
    const defaultMarker = defaultView.getByTestId("default-term");
    expect(
      fixtureHostProps(defaultMarker).onResponderTerminationRequest?.(
        touch(0, 0)
      )
    ).toBe(true);
    expect(defaultMarker.props.onResponderGrant).toBeUndefined();
    expect(defaultMarker.props.onResponderMove).toBeUndefined();
    expect(defaultMarker.props.onResponderRelease).toBeUndefined();
    expect("onResponderGrant" in defaultMarker.props).toBe(false);
    expect("onResponderMove" in defaultMarker.props).toBe(false);
    expect("onResponderRelease" in defaultMarker.props).toBe(false);
    await defaultView.unmount();

    const termination = jest.fn(() => false);
    const grant = jest.fn();
    const customView = await render(
      <FixtureSessionProvider value={fixture.session}>
        <ui.Marker
          longitude={10}
          latitude={20}
          anchor="bottom"
          onClick={jest.fn()}
          {...{
            hostProps: {
              testID: "custom-term",
              onResponderTerminationRequest: termination,
              onResponderGrant: grant,
            },
          }}
        />
      </FixtureSessionProvider>
    );
    const customMarker = customView.getByTestId("custom-term");
    expect(
      fixtureHostProps(customMarker).onResponderTerminationRequest?.(
        touch(0, 0)
      )
    ).toBe(false);
    expect(termination).toHaveBeenCalledTimes(1);
    fixtureHostProps(customMarker).onResponderGrant?.(touch(0, 0));
    expect(grant).toHaveBeenCalledTimes(1);
    await customView.unmount();
  });

  test.each([
    { label: "passive live", renderMode: "view" as const, hasClick: false },
    {
      label: "passive annotation",
      renderMode: "annotation" as const,
      hasClick: false,
    },
    {
      label: "interactive annotation",
      renderMode: "annotation" as const,
      hasClick: true,
    },
  ])(
    "$label marker skips AppState and facade touch props while preserving hostProps handlers",
    async ({ renderMode, hasClick }) => {
      const fixture = sessionFixture();
      const onClick = hasClick ? jest.fn() : undefined;
      const addListener = jest.spyOn(AppState, "addEventListener");
      addListener.mockClear();
      const plain = await render(
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker
            longitude={10}
            latitude={20}
            anchor="bottom"
            renderMode={renderMode}
            onClick={onClick}
            {...{ hostProps: { testID: "plain-marker" } }}
          />
        </FixtureSessionProvider>
      );
      expect(addListener).not.toHaveBeenCalled();
      const plainNode = plain.getByTestId("plain-marker");
      expect(plainNode.props.collapsable).toBe(false);
      for (const prop of [
        "onStartShouldSetResponder",
        "onResponderTerminationRequest",
        "onResponderGrant",
        "onResponderMove",
        "onResponderRelease",
        "onResponderTerminate",
        "onTouchStart",
        "onTouchMove",
        "onTouchEnd",
        "onTouchCancel",
      ]) {
        expect(plainNode.props[prop]).toBeUndefined();
        expect(prop in plainNode.props).toBe(false);
      }
      await plain.unmount();

      const hostStart = jest.fn(() => true);
      const hostTerminate = jest.fn(() => false);
      const hostTouchStart = jest.fn();
      const withHost = await render(
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker
            longitude={10}
            latitude={20}
            anchor="bottom"
            renderMode={renderMode}
            onClick={onClick}
            {...{
              hostProps: {
                testID: "host-handlers-marker",
                onStartShouldSetResponder: hostStart,
                onResponderTerminationRequest: hostTerminate,
                onTouchStart: hostTouchStart,
              },
            }}
          />
        </FixtureSessionProvider>
      );
      expect(addListener).not.toHaveBeenCalled();
      const hostNode = withHost.getByTestId("host-handlers-marker");
      expect(hostNode.props.collapsable).toBe(false);
      expect(hostNode.props.onStartShouldSetResponder).toBe(hostStart);
      expect(hostNode.props.onResponderTerminationRequest).toBe(hostTerminate);
      expect(hostNode.props.onTouchStart).toBe(hostTouchStart);
      expect(
        fixtureHostProps(hostNode).onStartShouldSetResponder?.(touch(0, 0))
      ).toBe(true);
      expect(
        fixtureHostProps(hostNode).onResponderTerminationRequest?.(touch(0, 0))
      ).toBe(false);
      fixtureHostProps(hostNode).onTouchStart?.(touch(0, 0));
      expect(hostTouchStart).toHaveBeenCalledTimes(1);
      await withHost.unmount();
    }
  );

  test("dynamically enabling onClick in background and disabling mid-touch manages AppState and touch cancellation", async () => {
    const fixture = sessionFixture();
    const clicked = jest.fn();
    let change: (state: AppStateStatus) => void = noop;
    const remove = jest.fn();
    const appState = jest.replaceProperty(AppState, "currentState", "active");
    const subscription = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, callback) => {
        change = callback;
        return { remove };
      });
    subscription.mockClear();
    try {
      const tree = (enabled: boolean) => (
        <FixtureSessionProvider value={fixture.session}>
          <ui.Marker
            longitude={10}
            latitude={20}
            anchor="bottom"
            onClick={enabled ? clicked : undefined}
            {...{ hostProps: { testID: "dynamic-marker" } }}
          />
        </FixtureSessionProvider>
      );
      const view = await render(tree(false));
      expect(subscription).not.toHaveBeenCalled();

      appState.replaceValue("background");
      await view.rerender(tree(true));
      expect(subscription).toHaveBeenCalledTimes(1);
      const marker = view.getByTestId("dynamic-marker");
      await beginTouch(marker, touch(0, 0));
      await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
      expect(clicked).not.toHaveBeenCalled();

      appState.replaceValue("active");
      await act(async () => change("active"));
      await beginTouch(marker, touch(0, 0));
      await nativeTouch(marker, "touchEnd", touch(0, 0, 0));
      expect(clicked).toHaveBeenCalledTimes(1);

      await beginTouch(marker, touch(0, 0));
      const capturedEnd = fixtureHostProps(marker).onTouchEnd;
      await view.rerender(tree(false));
      expect(remove).toHaveBeenCalledTimes(1);
      expect(
        view.getByTestId("dynamic-marker").props.onTouchEnd
      ).toBeUndefined();
      await view.rerender(tree(true));
      expect(subscription).toHaveBeenCalledTimes(2);
      await act(async () => capturedEnd?.(touch(0, 0, 0)));
      expect(clicked).toHaveBeenCalledTimes(1);
      await view.unmount();
    } finally {
      subscription.mockRestore();
      appState.restore();
    }
  });

  test.each([
    {
      label: "ui live",
      MarkerComponent: ui.Marker,
      renderMode: "view" as const,
    },
    {
      label: "ui annotation",
      MarkerComponent: ui.Marker,
      renderMode: "annotation" as const,
    },
    {
      label: "mapbox live",
      MarkerComponent: mapboxNativeUI.Marker,
      renderMode: "view" as const,
    },
    {
      label: "mapbox annotation",
      MarkerComponent: mapboxNativeUI.Marker,
      renderMode: "annotation" as const,
    },
    {
      label: "maplibre live",
      MarkerComponent: maplibreNativeUI.Marker,
      backend: "maplibre-native" as const,
      renderMode: "view" as const,
    },
    {
      label: "maplibre annotation",
      MarkerComponent: maplibreNativeUI.Marker,
      backend: "maplibre-native" as const,
      renderMode: "annotation" as const,
    },
  ])(
    "$label marker keeps a stable MarkerRef identity across coordinate rerenders",
    async ({ MarkerComponent, renderMode, backend }) => {
      const fixture = sessionFixture(backend);
      const refSpy = jest.fn<(handle: MarkerRef | null) => void>();
      const tree = (longitude: number) => (
        <FixtureSessionProvider value={fixture.session}>
          <MarkerComponent
            ref={refSpy}
            longitude={longitude}
            latitude={20}
            anchor="bottom"
            renderMode={renderMode}
          />
        </FixtureSessionProvider>
      );
      const view = await render(tree(10));
      expect(refSpy).toHaveBeenCalledTimes(1);
      const initialHandle = refSpy.mock.calls[0]?.[0];
      expect(initialHandle).toBeTruthy();

      await view.rerender(tree(11));
      await view.rerender(tree(12));
      expect(refSpy).toHaveBeenCalledTimes(1);
      await expect(initialHandle?.refresh()).resolves.toBeUndefined();

      await view.unmount();
      expect(refSpy).toHaveBeenCalledTimes(2);
      expect(refSpy).toHaveBeenLastCalledWith(null);
    }
  );
});

type MarkerView = Awaited<ReturnType<typeof render>>;

const measureLiveMarker = async (view: MarkerView): Promise<void> =>
  fireEvent(view.getByTestId("native-marker-overlay"), "layout", {
    nativeEvent: { layout: { width: 20, height: 40 } },
  });

const markerTop = (view: MarkerView): number =>
  finiteTop(
    StyleSheet.flatten(
      fixtureHostProps(view.getByTestId("native-marker-overlay")).style
    )?.top
  );

const finiteTop = (top: ViewStyle["top"]): number => {
  if (typeof top !== "number") {
    throw new Error("Expected a numeric marker top.");
  }
  return top;
};

test("native creation defaults compare by their effective values", async () => {
  const fixture = sessionFixture();
  const tree = (explicit: boolean) => (
    <FixtureSessionProvider value={fixture.session}>
      <BoundMarker
        longitude={10}
        latitude={20}
        anchor={explicit ? "bottom" : undefined}
        renderMode={explicit ? "view" : undefined}
      />
    </FixtureSessionProvider>
  );
  const mounted = await render(tree(false));
  await measureLiveMarker(mounted);
  expect(markerTop(mounted)).toBe(160);
  await mounted.rerender(tree(true));
  expect(markerTop(mounted)).toBe(160);
  await mounted.rerender(tree(false));
  expect(markerTop(mounted)).toBe(160);
  await mounted.unmount();
});

test.each([false, true])(
  "removing a nondefault native marker anchor requires remount (custom content: %s)",
  async (custom) => {
    const fixture = sessionFixture();
    const tree = (anchor?: "top") => (
      <FixtureSessionProvider value={fixture.session}>
        <BoundMarker longitude={10} latitude={20} anchor={anchor}>
          {custom ? <Text>custom</Text> : undefined}
        </BoundMarker>
      </FixtureSessionProvider>
    );
    const mounted = await render(tree("top"));
    await measureLiveMarker(mounted);
    expect(markerTop(mounted)).toBe(200);
    await expect(mounted.rerender(tree())).rejects.toThrow(
      'Marker changed the creation option "anchor"'
    );
  }
);

test("native marker defaults stay frozen when content changes", async () => {
  const fixture = sessionFixture();
  const tree = (custom: boolean, anchor?: "bottom" | "center") => (
    <FixtureSessionProvider value={fixture.session}>
      <BoundMarker longitude={10} latitude={20} anchor={anchor}>
        {custom ? <Text>custom</Text> : undefined}
      </BoundMarker>
    </FixtureSessionProvider>
  );
  const mounted = await render(tree(false));
  await measureLiveMarker(mounted);
  expect(markerTop(mounted)).toBe(160);
  await mounted.rerender(tree(true));
  expect(markerTop(mounted)).toBe(160);
  await mounted.rerender(tree(true, "bottom"));
  expect(markerTop(mounted)).toBe(160);
  await mounted.rerender(tree(true));
  expect(markerTop(mounted)).toBe(160);
  await expect(mounted.rerender(tree(true, "center"))).rejects.toThrow(
    'creation option "anchor"'
  );
});

test.each([false, true])(
  "native marker effective defaults work when initially explicit (custom content: %s)",
  async (custom) => {
    const expectedAnchor = custom ? "center" : "bottom";
    const expectedTop = custom ? 180 : 160;
    const fixture = sessionFixture();
    const tree = (explicit: boolean) => (
      <FixtureSessionProvider value={fixture.session}>
        <BoundMarker
          longitude={10}
          latitude={20}
          anchor={explicit ? expectedAnchor : undefined}
        >
          {custom ? <Text>custom</Text> : undefined}
        </BoundMarker>
      </FixtureSessionProvider>
    );
    const mounted = await render(tree(true));
    await measureLiveMarker(mounted);
    expect(markerTop(mounted)).toBe(expectedTop);
    await mounted.rerender(tree(false));
    expect(markerTop(mounted)).toBe(expectedTop);
    await mounted.rerender(tree(true));
    expect(markerTop(mounted)).toBe(expectedTop);
    await mounted.unmount();
  }
);
