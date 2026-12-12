import { expect, jest, test } from "@jest/globals";
import { act, fireEvent, render } from "@testing-library/react-native";
import { createElement, createRef, forwardRef, useLayoutEffect } from "react";
import type { ComponentType, ReactNode, RefAttributes } from "react";
import { StyleSheet, Text } from "react-native";
import type { ViewProps } from "react-native";

import {
  emptyStyle,
  initialViewState,
  routes,
} from "../../example-map/src/scenarios/map-fixture.js";
import { useNativeMapPresentation } from "../src/adapters/shared/index.js";
import type { NativeBackend } from "../src/contracts/index.js";
import type { MapRef } from "../src/contracts/index.js";
import type { LayerProps, SymbolLayout } from "../src/contracts/index.js";
import type { NativeMapInputs, NativeMapRef } from "../src/contracts/index.js";
import type { SourceProps } from "../src/contracts/index.js";
import type { MarkerRef } from "../src/contracts/index.js";
import { createNativeMapBinding } from "../src/facade/native-map.js";
import { UserLocation } from "../src/native-extensions.js";
import { readNativeTestCallback } from "./native-test-events.js";

type SelectedHandle = NativeMapRef & { getWrapperMap(): Promise<object> };
type MarkerCoordinates = {
  readonly longitude: number;
  readonly latitude: number;
  readonly children?: ReactNode;
};
type MapLookup<Handle> = Readonly<Record<string, Handle | undefined>>;

interface NativeEntry<Handle extends SelectedHandle> {
  readonly Map: ComponentType<
    NativeMapInputs & { readonly hostProps?: ViewProps } & RefAttributes<Handle>
  >;
  readonly MapProvider: ComponentType<{ readonly children?: ReactNode }>;
  readonly Source: ComponentType<SourceProps>;
  readonly Layer: ComponentType<LayerProps>;
  readonly Marker: ComponentType<MarkerCoordinates & RefAttributes<MarkerRef>>;
  useMap(this: void): MapLookup<Handle>;
}

const rejectForeignRegistration = (): never => {
  throw new Error("Selected components reached the foreign binding.");
};

const LayoutProbe = () => {
  const layout = useNativeMapPresentation().nativeLayout;
  return (
    <Text testID="observed-layout">
      {layout ? `${layout.width}x${layout.height}` : "unset"}
    </Text>
  );
};

/**
 * Tests component binding, provider lookup, and the host for a selected entry.
 *
 * @param entry - Native entry under test.
 * @param backend - Backend represented by this entry.
 * @param checkLayer - Verifies style conversion and source injection on the wrapper layer.
 */
export const testNativeEntryBinding = <Handle extends SelectedHandle>(
  entry: NativeEntry<Handle>,
  backend: NativeBackend,
  checkLayer: () => void
): void => {
  const { Map: NativeMap, MapProvider, Source, Layer, Marker, useMap } = entry;

  test("maps the desktop touchZoomRotate flag to both native gestures", async () => {
    const view = await render(
      <NativeMap mapStyle={emptyStyle} touchZoomRotate={false} />
    );
    const expectGestureProps = (pinchZoomEnabled: boolean) => {
      expect(view.getByTestId("wrapper-map").props).toMatchObject(
        backend === "mapbox-native"
          ? { gestureSettings: { pinchZoomEnabled }, rotateEnabled: false }
          : { touchZoom: pinchZoomEnabled, touchRotate: false }
      );
    };
    expectGestureProps(false);
    await view.rerender(
      <NativeMap mapStyle={emptyStyle} touchZoomRotate touchRotate={false} />
    );
    expectGestureProps(true);
  });

  test("rejects the wrapper-only text-variable-anchor-offset layout", async () => {
    await expect(
      render(
        <Layer
          id="symbol"
          type="symbol"
          layout={{ "text-variable-anchor-offset": ["top", [0, 1]] }}
        />
      )
    ).rejects.toThrow(
      `text-variable-anchor-offset is not available on ${backend}.`
    );
  });

  const renderSymbolLayout = (layout: SymbolLayout) => (
    <NativeMap mapStyle={emptyStyle} initialViewState={initialViewState}>
      <Source id="routes" type="geojson" data={routes}>
        {createElement(Layer, { id: "labels", type: "symbol", layout })}
      </Source>
    </NativeMap>
  );

  test.each([
    { "icon-overlap": "always" },
    { "text-overlap": "always" },
  ] as const)(
    "rejects unsupported symbol layout %j nested under a source on mount and update",
    async (unsupported) => {
      const [field] = Object.keys(unsupported);
      const message = overlapError(field, backend);
      await expect(render(renderSymbolLayout(unsupported))).rejects.toThrow(
        message
      );

      const valid: SymbolLayout = { "text-field": ["get", "name"] };
      const view = await render(renderSymbolLayout(valid));
      await expect(
        view.rerender(renderSymbolLayout({ ...valid, ...unsupported }))
      ).rejects.toThrow(message);
    }
  );

  test("treats undefined as unset and still rejects a falsy symbol option on update", async () => {
    const view = await render(
      <Layer id="symbol" type="symbol" layout={{ "text-overlap": undefined }} />
    );
    await expect(
      view.rerender(
        // @ts-expect-error Exercise a JavaScript value outside the style-spec types.
        <Layer id="symbol" type="symbol" layout={{ "text-overlap": false }} />
      )
    ).rejects.toThrow(overlapError("text-overlap", backend));
  });

  const renderVectorLayer = (id: string, sourceLayer: string) =>
    createElement(Layer, {
      key: id,
      id,
      type: "line",
      "source-layer": sourceLayer,
    });

  test("a new key permits creation changes while an update keeps the committed source layer", async () => {
    const view = await render(renderVectorLayer("routes", "road"));
    await view.rerender(renderVectorLayer("bridges", "bridge"));
    const testId = backend === "mapbox-native" ? "LineLayer" : "Layer";
    expect(view.getByTestId(testId).props.id).toBe("bridges");

    await expect(
      view.rerender(renderVectorLayer("bridges", "road"))
    ).rejects.toThrow(
      'Layer "bridges" changed the creation option "source-layer".'
    );
  });

  test.each(["vector", "raster", "raster-dem"] as const)(
    "rejects a raw string of tile URL templates for a %s source",
    async (type) => {
      const tile = "https://example.com/{z}/{x}/{y}";
      await expect(
        render(
          // @ts-expect-error Exercise a raw JavaScript source prop.
          <Source id="tiles" type={type} tiles={tile} />
        )
      ).rejects.toThrow(TypeError);
    }
  );

  test("treats a raw null tile list as omitted", async () => {
    const url = "https://example.com/tiles.json";
    await expect(
      render(
        // @ts-expect-error Exercise a raw JavaScript source prop.
        <Source id="tiles" type="vector" url={url} tiles={null} />
      )
    ).resolves.toBeDefined();
  });

  const renderUserLocation = (latitude: number) =>
    createElement(
      NativeMap,
      { mapStyle: emptyStyle },
      <UserLocation
        position={{ lngLat: [7, latitude], accuracy: 30 }}
        showAccuracyCircle
      />
    );

  test("supplied location updates keep its accuracy and dot layers mounted", async () => {
    const view = await render(renderUserLocation(8));
    const layerTestId = /^(FillLayer|CircleLayer|Layer)$/;
    const layers = view.getAllByTestId(layerTestId);
    expect(layers).toHaveLength(2);
    const [accuracy, dot] = layers;
    const sourceProp = backend === "mapbox-native" ? "sourceID" : "source";
    expect(accuracy.props[sourceProp]).toMatch(/^one-map-location-/);
    expect(dot.props[sourceProp]).toBe(accuracy.props[sourceProp]);

    await view.rerender(renderUserLocation(9));
    const [updatedAccuracy, updatedDot] = view.getAllByTestId(layerTestId);
    expect(updatedAccuracy).toBe(accuracy);
    expect(updatedDot).toBe(dot);
  });

  test("binds a map, source, layer, and marker without setup", async () => {
    const ref = createRef<Handle>();
    const detach = jest.fn<() => void>(() => {
      ref.current = null;
    });
    const attach = jest.fn((map: Handle | null) => {
      ref.current = map;
      return detach;
    });
    const markerRef = createRef<MarkerRef>();
    const record = jest.fn<(maps: MapLookup<Handle>) => void>();
    const onLoad = jest.fn();
    const Probe = () => {
      const maps = useMap();
      useLayoutEffect(() => record(maps), [maps]);
      return null;
    };

    const view = await render(
      <NativeMap
        id="harbor"
        ref={attach}
        mapStyle={emptyStyle}
        initialViewState={initialViewState}
        onLoad={onLoad}
      >
        <Source id="routes" type="geojson" data={routes} cluster>
          <Layer id="route-line" type="line" paint={{ "line-width": 3 }} />
        </Source>
        <Marker ref={markerRef} longitude={-122.34} latitude={47.61} />
        <Probe />
      </NativeMap>
    );

    const access = record.mock.lastCall?.[0];
    const handle = ref.current;
    if (!access?.current || !handle) {
      throw new Error("Expected both enclosing and forwarded handles.");
    }
    expect(access.harbor).toBeUndefined();
    expect(access["constructor"]).toBeUndefined();
    expect(Object.keys(access.current).sort()).toEqual(
      Object.keys(handle).sort()
    );
    expect("flyTo" in access.current).toBe(true);
    for (const clusterMethod of [
      "getClusterExpansionZoom",
      "getClusterLeaves",
      "getClusterChildren",
    ]) {
      expect(handle).not.toHaveProperty(clusterMethod);
      expect(access.current).not.toHaveProperty(clusterMethod);
    }
    expect("getMap" in access.current).toBe(false);
    expect(access.current).not.toHaveProperty("getMap");
    const { flyTo } = access.current;
    expect(access.current.flyTo).toBe(flyTo);
    expect(String(access.current)).toBe("[object Object]");
    expect(JSON.stringify(access.current)).toBe("{}");
    const mountedSource = handle.getSource("routes");
    if (!mountedSource) {
      throw new Error("Expected a mounted GeoJSON source.");
    }
    expect(access.current.getSource("routes")).toBe(mountedSource);
    await expect(access.current.getWrapperMap()).resolves.toBe(
      await handle.getWrapperMap()
    );
    await expect(mountedSource.getClusterExpansionZoom(7)).resolves.toBe(13);
    checkLayer();
    expect(markerRef.current).not.toBeNull();
    const wrapper = view.getByTestId("wrapper-map");
    const onDidFinishLoadingMap = readNativeTestCallback<[]>(
      wrapper.props.onDidFinishLoadingMap
    );
    expect(view.getByTestId("native-marker-overlay").props.pointerEvents).toBe(
      "none"
    );
    await act(async () => onDidFinishLoadingMap());
    expect(onLoad).toHaveBeenCalledTimes(1);
    expect(view.getByTestId("native-marker-overlay").props.pointerEvents).toBe(
      "auto"
    );
    expect(attach).toHaveBeenCalledTimes(1);
    expect(detach).not.toHaveBeenCalled();
    await view.unmount();
    expect(detach).toHaveBeenCalledTimes(1);
    expect(ref.current).toBeNull();
    expect(markerRef.current).toBeNull();
    expect(access.current.getSource("routes")).toBeUndefined();
    await expect(access.current.getWrapperMap()).rejects.toThrow(
      "not attached"
    );
    await act(async () => onDidFinishLoadingMap());
    expect(onLoad).toHaveBeenCalledTimes(1);
  });

  const NamedMapProbe = ({
    observe,
    id,
  }: {
    readonly observe: (handle: Handle | undefined) => void;
    readonly id: string;
  }) => {
    const maps = useMap();
    const map = maps[id];
    useLayoutEffect(() => observe(map), [map, observe]);
    expect(maps.current).toBeUndefined();
    return null;
  };

  test("keeps named handles local to each provider and follows replacement", async () => {
    const named = jest.fn<(map: Handle | undefined) => void>();
    const defaultNamed = jest.fn<(map: Handle | undefined) => void>();
    const innerNamed = jest.fn<(map: Handle | undefined) => void>();
    const { MapProvider: ForeignProvider, useMap: useForeignMap } =
      createNativeMapBinding(
        forwardRef<MapRef, NativeMapInputs>(rejectForeignRegistration),
        {
          backend:
            backend === "mapbox-native" ? "maplibre-native" : "mapbox-native",
          Source: rejectForeignRegistration,
          Layer: rejectForeignRegistration,
          Images: rejectForeignRegistration,
          Marker: rejectForeignRegistration,
        }
      );
    const ForeignProbe = () => {
      const maps = useForeignMap();
      expect(maps.default).toBeUndefined();
      expect(maps.current).toBeUndefined();
      return <Text>Foreign lookup</Text>;
    };
    const scene = (generation: number | null) => (
      <>
        <MapProvider>
          <NamedMapProbe observe={named} id="harbor" />
          <NamedMapProbe observe={defaultNamed} id="default" />
          {generation !== null && (
            <NativeMap
              id="harbor"
              key={generation}
              mapStyle={emptyStyle}
              initialViewState={initialViewState}
            >
              <Source id="routes" type="geojson" data={routes}>
                <Layer id="route-line" type="line" />
              </Source>
              <Marker longitude={-122.34} latitude={47.61}>
                <Text>Vessel</Text>
              </Marker>
            </NativeMap>
          )}
          <NativeMap
            mapStyle={emptyStyle}
            initialViewState={initialViewState}
          />
          <MapProvider>
            <NamedMapProbe observe={innerNamed} id="harbor" />
            <NativeMap
              id="harbor"
              mapStyle={emptyStyle}
              initialViewState={initialViewState}
            />
          </MapProvider>
        </MapProvider>
        <ForeignProvider>
          <NativeMap mapStyle={emptyStyle}>
            <ForeignProbe />
          </NativeMap>
        </ForeignProvider>
      </>
    );

    const view = await render(scene(1));
    const old = named.mock.lastCall?.[0];
    const inner = innerNamed.mock.lastCall?.[0];
    const defaultMap = defaultNamed.mock.lastCall?.[0];
    expect(old).toBeDefined();
    expect(inner).toBeDefined();
    expect(defaultMap).toBeDefined();
    expect(view.getByText("Foreign lookup")).toBeDefined();
    expect(old).not.toBe(inner);
    expect(defaultMap).not.toBe(old);
    expect(view.getByText("Vessel")).toBeDefined();
    await view.rerender(scene(2));
    expect(named.mock.lastCall?.[0]).toBeDefined();
    expect(named.mock.lastCall?.[0]).not.toBe(old);
    await expect(old?.getWrapperMap()).rejects.toThrow("not attached");
    await view.rerender(scene(null));
    expect(named).toHaveBeenLastCalledWith(undefined);
    expect(innerNamed.mock.lastCall?.[0]).toBe(inner);
    expect(defaultNamed.mock.lastCall?.[0]).toBe(defaultMap);
  });

  test("host shell applies style precedence, mounts trailing PortalHost, forwards layout, and isolates sibling portal names", async () => {
    const hostOnLayout = jest.fn();
    const mapStyle = { flex: 1, backgroundColor: "#111111" };
    const hostStyle = { backgroundColor: "#222222", marginTop: 12 };
    const view = await render(
      <>
        <NativeMap
          mapStyle={emptyStyle}
          initialViewState={initialViewState}
          style={mapStyle}
          hostProps={{
            testID: "native-host-a",
            style: hostStyle,
            onLayout: hostOnLayout,
          }}
        >
          <LayoutProbe />
          <Marker longitude={-122.34} latitude={47.61}>
            <Text>Pin A</Text>
          </Marker>
        </NativeMap>
        <NativeMap
          mapStyle={emptyStyle}
          initialViewState={initialViewState}
          hostProps={{ testID: "native-host-b" }}
        >
          <Marker longitude={-122.34} latitude={47.61}>
            <Text>Pin B</Text>
          </Marker>
        </NativeMap>
      </>
    );

    const hostA = view.getByTestId("native-host-a");
    const hostB = view.getByTestId("native-host-b");
    expect(hostA.parent?.type).toBe("PortalProvider");
    expect(hostA.props.style).toEqual([mapStyle, hostStyle]);
    expect(StyleSheet.flatten(hostA.props.style)).toMatchObject({
      flex: 1,
      backgroundColor: "#222222",
      marginTop: 12,
    });
    expect(hostA.children).toHaveLength(2);
    const [rendererA, portalHostA] = hostA.children;
    const [, portalHostB] = hostB.children;
    if (
      !rendererA ||
      typeof rendererA === "string" ||
      !portalHostA ||
      typeof portalHostA === "string" ||
      !portalHostB ||
      typeof portalHostB === "string"
    ) {
      throw new Error("Expected renderer and PortalHost host children.");
    }
    expect(rendererA.type).toBe(
      backend === "mapbox-native" ? "MapView" : "MaplibreMap"
    );
    expect(rendererA.props.testID).toBe("wrapper-map");
    expect(portalHostA.type).toBe("PortalHost");
    expect(portalHostA.props.style).toEqual({
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    });
    expect(typeof portalHostA.props.name).toBe("string");
    expect(portalHostA.props.name).not.toBe("");
    expect(typeof portalHostB.props.name).toBe("string");
    expect(portalHostB.props.name).not.toBe("");
    expect(portalHostA.props.name).not.toBe(portalHostB.props.name);

    const overlays = view.getAllByTestId("native-marker-overlay");
    expect(overlays[0]?.parent?.props.hostName).toBe(portalHostA.props.name);
    expect(overlays[1]?.parent?.props.hostName).toBe(portalHostB.props.name);
    expect(view.getByTestId("observed-layout").props.children).toBe("unset");

    const layoutEvent = {
      nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 240 } },
    };
    await fireEvent(hostA, "layout", layoutEvent);
    expect(hostOnLayout).toHaveBeenCalledTimes(1);
    expect(hostOnLayout.mock.calls[0]?.[0]).toBe(layoutEvent);
    expect(view.getByTestId("observed-layout").props.children).toBe("320x240");
    await view.unmount();
  });
};

const overlapError = (field: string, backend: NativeBackend): string =>
  backend === "maplibre-native"
    ? `Layer property "${field}" is unsupported`
    : `${field} is not available on ${backend}.`;
