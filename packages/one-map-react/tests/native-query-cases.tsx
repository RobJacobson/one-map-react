import { expect, jest, test } from "@jest/globals";
import { act, fireEvent, render } from "@testing-library/react-native";
import { createRef } from "react";
import type { ComponentType, RefAttributes } from "react";

import {
  emptyStyle,
  initialViewState,
  routes,
} from "../../example-map/src/scenarios/map-fixture.js";
import type { NativeBackend } from "../src/contracts/index.js";
import type { LayerProps } from "../src/contracts/index.js";
import type {
  NativeClickEvent,
  NativeMapInputs,
  NativeMapRef,
} from "../src/contracts/index.js";
import type { GeoJsonFeature, SourceProps } from "../src/contracts/index.js";
import { readNativeTestCallback } from "./native-test-events.js";

interface NativeQueryEntry<Handle extends NativeMapRef> {
  readonly Map: ComponentType<NativeMapInputs & RefAttributes<Handle>>;
  readonly Source: ComponentType<SourceProps>;
  readonly Layer: ComponentType<LayerProps>;
}

/** Results sent by the SDK mocks, including malformed bridge payloads. */
export type MockQueryPayload =
  | object
  | string
  | number
  | boolean
  | null
  | undefined;

type MockQueryResult = jest.Mock<
  (...args: Array<never>) => Promise<MockQueryPayload>
>;

interface NativeQueryFixture {
  readonly rendered: MockQueryResult;
  readonly source: MockQueryResult;
  readonly children: MockQueryResult;
  readonly leaves: MockQueryResult;
  readonly state: MockQueryResult;
  readonly clusterZoom: jest.Mock<(...args: Array<never>) => Promise<number>>;
  readonly checkRenderedQuery: (layers: ReadonlyArray<string>) => void;
  readonly renderedQueryCount: () => number;
}

/** A valid query hit shared by the backend fixtures. */
export const routeQueryFeature = {
  type: "Feature",
  id: 1,
  properties: { kind: "route" },
  geometry: { type: "Point", coordinates: [-122.34, 47.61] },
} satisfies GeoJsonFeature;

const missingRenderedQuery = () => {
  throw new Error("Rendered query was never dispatched.");
};

const missingSourceQuery = () => {
  throw new Error("Source query was never dispatched.");
};

/**
 * Tests query validation, click ordering, feature state, and cluster lifetimes.
 *
 * @param entry - Native entry under test.
 * @param backend - Backend represented by this entry.
 * @param fixture - Wrapper mocks and dispatch checks for that backend.
 */
export const testNativeQueries = <Handle extends NativeMapRef>(
  { Map: NativeMap, Source, Layer }: NativeQueryEntry<Handle>,
  backend: NativeBackend,
  fixture: NativeQueryFixture
): void => {
  const makePress = (
    lngLat: readonly [number, number],
    point: readonly [number, number]
  ) =>
    backend === "mapbox-native"
      ? {
          geometry: { coordinates: lngLat },
          properties: { screenPointX: point[0], screenPointY: point[1] },
        }
      : { nativeEvent: { lngLat, point } };
  const press = makePress([-122.34, 47.61], [23, 41]);

  const wrapperFeatureResult = (features: ReadonlyArray<unknown>) =>
    backend === "mapbox-native"
      ? { type: "FeatureCollection", features }
      : features;

  const deferRenderedQuery = (featureId?: number) => {
    let complete: (error?: Error) => void = missingRenderedQuery;
    const features =
      featureId === undefined
        ? [routeQueryFeature, routeQueryFeature]
        : [{ ...routeQueryFeature, id: featureId }];
    fixture.rendered.mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          complete = (error) => {
            if (error) {
              reject(error);
            } else {
              resolve(wrapperFeatureResult(features));
            }
          };
        })
    );
    return (error?: Error) => complete(error);
  };

  test("attaches wrapper onPress only for click delivery or filtered query errors", async () => {
    const onClick = jest.fn();
    const onError = jest.fn();
    const view = await render(<NativeMap mapStyle={emptyStyle} />);
    expect(view.getByTestId("wrapper-map").props.onPress).toBeUndefined();

    await view.rerender(<NativeMap mapStyle={emptyStyle} onClick={onClick} />);
    expect(view.getByTestId("wrapper-map").props.onPress).toEqual(
      expect.any(Function)
    );

    await view.rerender(
      <NativeMap mapStyle={emptyStyle} interactiveLayerIds={["route-line"]} />
    );
    expect(view.getByTestId("wrapper-map").props.onPress).toBeUndefined();

    await view.rerender(
      <NativeMap
        mapStyle={emptyStyle}
        interactiveLayerIds={["route-line"]}
        onError={onError}
      />
    );
    const error = new Error("native feature query failed");
    const completePress = deferRenderedQuery();
    await fireEvent(view.getByTestId("wrapper-map"), "press", press);
    await act(async () => completePress(error));
    expect(onError).toHaveBeenCalledWith({ error });

    await view.rerender(<NativeMap mapStyle={emptyStyle} onError={onError} />);
    expect(view.getByTestId("wrapper-map").props.onPress).toBeUndefined();
  });

  test("delivers a pending filtered click after replacing the callback ref", async () => {
    const attach = jest.fn<(map: Handle | null) => void>();
    const replacement = jest.fn<(map: Handle | null) => void>();
    const onClick = jest.fn<(event: NativeClickEvent) => void>();
    const scene = (ref: typeof attach) => (
      <NativeMap
        ref={ref}
        mapStyle={emptyStyle}
        interactiveLayerIds={["route-line"]}
        onClick={onClick}
      />
    );
    const view = await render(scene(attach));
    const map = attach.mock.lastCall?.[0];
    expect(map).toBeTruthy();

    const wrapper = readNativeTestCallback<[ReturnType<typeof makePress>]>(
      view.getByTestId("wrapper-map").props.onPress
    );
    const completePress = deferRenderedQuery();
    await act(async () => wrapper(press));
    await view.rerender(scene(replacement));
    expect(attach).toHaveBeenLastCalledWith(null);
    expect(replacement.mock.lastCall?.[0]).toBe(map);
    expect(onClick).not.toHaveBeenCalled();

    await act(async () => completePress());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick.mock.lastCall?.[0].features).toHaveLength(2);
  });

  test("delivers filtered clicks in press order when native queries finish in reverse", async () => {
    const onClick = jest.fn<(event: NativeClickEvent) => void>();
    const view = await render(
      <NativeMap
        mapStyle={emptyStyle}
        interactiveLayerIds={["route-line"]}
        onClick={onClick}
      />
    );
    const wrapper = view.getByTestId("wrapper-map");
    const secondPress = makePress([-122.35, 47.62], [24, 42]);
    const calls = fixture.renderedQueryCount();
    const finishFirst = deferRenderedQuery(1);
    const finishSecond = deferRenderedQuery(2);
    await fireEvent(wrapper, "press", press);
    await fireEvent(wrapper, "press", secondPress);
    expect(fixture.renderedQueryCount()).toBe(calls + 2);

    await act(async () => finishSecond());
    expect(onClick).not.toHaveBeenCalled();

    await act(async () => finishFirst());
    expect(onClick.mock.calls).toEqual([
      [
        {
          lngLat: [-122.34, 47.61],
          point: [23, 41],
          features: [expect.objectContaining({ id: 1 })],
        },
      ],
      [
        {
          lngLat: [-122.35, 47.62],
          point: [24, 42],
          features: [expect.objectContaining({ id: 2 })],
        },
      ],
    ]);
  });

  test("reports a malformed filtered result in press order", async () => {
    const deliver = jest.fn();
    const view = await render(
      <NativeMap
        mapStyle={emptyStyle}
        interactiveLayerIds={["route-line"]}
        onClick={(event) => deliver("click", event)}
        onError={(event) => deliver("error", event)}
      />
    );
    const wrapper = view.getByTestId("wrapper-map");
    const completeFirst = deferRenderedQuery(1);
    await fireEvent(wrapper, "press", press);
    fixture.rendered.mockResolvedValueOnce(
      wrapperFeatureResult([routeQueryFeature, null])
    );
    await fireEvent(wrapper, "press", press);
    expect(deliver).not.toHaveBeenCalled();

    await act(async () => completeFirst());
    expect(deliver.mock.calls).toEqual([
      ["click", expect.objectContaining({ features: [routeQueryFeature] })],
      ["error", { error: expect.any(Error) }],
    ]);
  });

  test("maps desktop point and bounds fields, viewport queries, and style readiness", async () => {
    const ref = createRef<Handle>();
    const onStyleData = jest.fn();
    const view = await render(
      <NativeMap ref={ref} mapStyle={emptyStyle} onStyleData={onStyleData} />
    );
    const map = ref.current;
    if (!map) {
      throw new Error("Map is detached.");
    }

    const center = await map.getCenter();
    expect([center.lng, center.lat]).toEqual(center);
    const point = await map.project({ lng: center.lng, lat: center.lat });
    expect([point.x, point.y]).toEqual(point);
    const unprojected = await map.unproject({ x: point.x, y: point.y });
    expect(unprojected.lng).toBe(unprojected[0]);
    const bounds = await map.getBounds();
    expect(bounds.toArray()).toEqual(bounds);
    expect(bounds.getWest()).toBe(bounds[0][0]);
    expect(bounds.getNorthEast().lat).toBe(bounds[1][1]);
    await expect(
      map.queryRenderedFeatures({ layers: ["route-line"] })
    ).resolves.toBeDefined();
    await expect(
      map.queryRenderedFeatures({ x: 3, y: 4 })
    ).resolves.toBeDefined();
    await expect(
      map.queryRenderedFeatures([
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ])
    ).resolves.toBeDefined();

    const onDidFinishLoadingStyle = readNativeTestCallback<[]>(
      view.getByTestId("wrapper-map").props.onDidFinishLoadingStyle
    );
    expect(onStyleData).not.toHaveBeenCalled();
    await act(async () => onDidFinishLoadingStyle());
    expect(onStyleData).toHaveBeenCalledTimes(1);
  });

  test("dispatches the layer selection read from a rendered query", async () => {
    const ref = createRef<Handle>();
    await render(<NativeMap ref={ref} mapStyle={emptyStyle} />);
    const map = ref.current;
    if (!map) {
      throw new Error("Map is detached.");
    }

    const layers = ["roads"];
    let layerReads = 0;
    await map.queryRenderedFeatures([10, 20], {
      get layers() {
        layerReads += 1;
        return layerReads === 1 ? layers : [];
      },
    });

    fixture.checkRenderedQuery(layers);
    expect(layerReads).toBe(1);
  });

  test("rejects malformed rendered, source, and cluster results", async () => {
    const ref = createRef<Handle>();
    await render(
      <NativeMap ref={ref} mapStyle={emptyStyle}>
        <Source id="tiles" type="vector" url="https://example.com/t.json" />
        <Source id="routes" type="geojson" data={routes} cluster />
      </NativeMap>
    );
    const map = ref.current;
    const source = map?.getSource("routes");
    if (!map || !source) {
      throw new Error("Expected a mounted GeoJSON source.");
    }

    const malformed = wrapperFeatureResult([
      routeQueryFeature,
      { type: "Feature" },
    ]);
    fixture.rendered.mockResolvedValueOnce(malformed);
    fixture.source.mockResolvedValueOnce(malformed);
    fixture.children.mockResolvedValueOnce(malformed);
    await Promise.all([
      expect(map.queryRenderedFeatures([10, 20])).rejects.toThrow(
        "queryRenderedFeatures returned an invalid feature"
      ),
      expect(
        map.querySourceFeatures("tiles", { sourceLayer: "way" })
      ).rejects.toThrow("querySourceFeatures returned an invalid feature"),
      expect(source.getClusterChildren(7)).rejects.toThrow(
        "getClusterChildren returned an invalid feature"
      ),
    ]);
  });

  test("validates nested state returned by the wrapper", async () => {
    const ref = createRef<Handle>();
    await render(
      <NativeMap ref={ref} mapStyle={emptyStyle}>
        <Source id="routes" type="geojson" data={routes} />
      </NativeMap>
    );
    const map = ref.current;
    if (!map) {
      throw new Error("Map is detached.");
    }
    const target = { source: "routes", id: 1 };
    const valid = { metadata: { counts: [0, 1], flags: [false] } };
    fixture.state
      .mockResolvedValueOnce(valid)
      .mockResolvedValueOnce({ metadata: { counts: [0, Infinity] } });
    await expect(map.getFeatureState(target)).resolves.toBe(valid);
    await expect(map.getFeatureState(target)).rejects.toThrow(
      'Feature state key "metadata"'
    );
  });

  test.each(["rendered", "source"] as const)(
    "%s queries read each applicable option once",
    async (kind) => {
      const ref = createRef<Handle>();
      await render(
        <NativeMap ref={ref} mapStyle={emptyStyle}>
          <Source id="tiles" type="vector" url="https://example.com/t.json" />
        </NativeMap>
      );
      const map = ref.current;
      if (!map) {
        throw new Error("Map is detached.");
      }

      const readFilter = jest.fn(() => ["==", "kind", "route"] as const);
      const readSourceLayer = jest.fn(() => "way");
      const options = {
        get filter() {
          return readFilter();
        },
        get sourceLayer() {
          return readSourceLayer();
        },
      };

      if (kind === "rendered") {
        await map.queryRenderedFeatures([10, 20], options);
      } else {
        await map.querySourceFeatures("tiles", options);
      }

      expect(readFilter).toHaveBeenCalledTimes(1);
      expect(readSourceLayer).toHaveBeenCalledTimes(kind === "source" ? 1 : 0);
    }
  );

  test.each([
    {
      name: "point missing x",
      target: { y: 20 },
      message: "A map point must contain x and y.",
    },
    {
      name: "function",
      target: () => {},
      message:
        "A rendered query target must be a point, rectangle, or options object.",
    },
  ])(
    "rejects a malformed rendered query before dispatch ($name)",
    async ({ target, message }) => {
      const ref = createRef<Handle>();
      await render(<NativeMap ref={ref} mapStyle={emptyStyle} />);
      const map = ref.current;
      if (!map) {
        throw new Error("Map is detached.");
      }

      const calls = fixture.renderedQueryCount();
      await expect(
        // @ts-expect-error Exercise a raw JavaScript query target.
        map.queryRenderedFeatures(target, { layers: ["roads"] })
      ).rejects.toThrow(message);
      expect(fixture.renderedQueryCount()).toBe(calls);
    }
  );

  test("an explicit empty layer list matches no layers on an attached map", async () => {
    const ref = createRef<Handle>();
    const onClick = jest.fn<(event: NativeClickEvent) => void>();
    const view = await render(
      <NativeMap
        ref={ref}
        mapStyle={emptyStyle}
        interactiveLayerIds={[]}
        onClick={onClick}
      />
    );
    const map = ref.current;
    if (!map) {
      throw new Error("Map is detached.");
    }

    await expect(map.queryRenderedFeatures({ layers: [] })).resolves.toEqual(
      []
    );
    await expect(
      map.queryRenderedFeatures(
        { x: 10, y: 20 },
        {
          layers: [],
          get filter(): never {
            throw new Error("An empty layer selection does not use a filter.");
          },
        }
      )
    ).resolves.toEqual([]);
    const wrapper = readNativeTestCallback<[ReturnType<typeof makePress>]>(
      view.getByTestId("wrapper-map").props.onPress
    );
    await act(async () => wrapper(press));
    expect(onClick.mock.lastCall?.[0]?.features).toEqual([]);

    await view.unmount();
    await expect(map.queryRenderedFeatures({ layers: [] })).rejects.toThrow(
      "not attached"
    );
  });

  test.each(["route-line", "", null])(
    "rejects a raw rendered-query layer list of %j",
    async (layers) => {
      const ref = createRef<Handle>();
      await render(<NativeMap ref={ref} mapStyle={emptyStyle} />);
      const map = ref.current;
      if (!map) {
        throw new Error("Map is detached.");
      }

      await expect(
        // @ts-expect-error Exercise a raw JavaScript query option.
        map.queryRenderedFeatures({ layers })
      ).rejects.toThrow(TypeError);
    }
  );

  test("preserves dispatched source queries across replacement and drops detached clicks", async () => {
    const ref = createRef<Handle>();
    const onClick = jest.fn<(event: NativeClickEvent) => void>();
    const onError = jest.fn();
    const scene = (mapKey: number, sourceKey: number | null, data = routes) => (
      <NativeMap
        key={mapKey}
        ref={ref}
        mapStyle={emptyStyle}
        initialViewState={initialViewState}
        interactiveLayerIds={["route-line"]}
        onClick={onClick}
        onError={onError}
      >
        {sourceKey !== null && (
          <Source
            key={sourceKey}
            id="routes"
            type="geojson"
            data={data}
            cluster
          >
            <Layer id="route-line" type="line" />
          </Source>
        )}
      </NativeMap>
    );
    const view = await render(scene(1, 1));
    const original = ref.current;
    if (!original) {
      throw new Error("Original map is detached.");
    }
    let completeSource: (zoom: number) => void = missingSourceQuery;
    fixture.clusterZoom.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          completeSource = resolve;
        })
    );
    const source = original.getSource("routes");
    if (!source) {
      throw new Error("GeoJSON source is detached.");
    }
    expect(original.getSource("missing")).toBeUndefined();
    expect(original.getSource("routes")).toBe(source);
    await view.rerender(scene(1, 1, { ...routes, features: [] }));
    expect(original.getSource("routes")).toBe(source);
    const sourceQuery = source.getClusterExpansionZoom(7);
    await view.rerender(scene(1, 2));
    const replacement = original.getSource("routes");
    if (!replacement) {
      throw new Error("Replacement source is detached.");
    }
    expect(replacement).not.toBe(source);
    await expect(source.getClusterExpansionZoom(7)).rejects.toThrow(
      "no longer mounted"
    );

    const leaves = [routeQueryFeature, routeQueryFeature];
    const children = backend === "mapbox-native" ? leaves : [routeQueryFeature];
    await expect(replacement.getClusterChildren(7)).resolves.toEqual(children);
    await expect(replacement.getClusterLeaves(7, 5, 2)).resolves.toEqual(
      leaves
    );

    const onExpansion = jest.fn();
    const onChildren = jest.fn();
    const onLeaves = jest.fn();
    expect(replacement.getClusterExpansionZoom(7, onExpansion)).toBe(
      replacement
    );
    expect(replacement.getClusterChildren(7, onChildren)).toBe(replacement);
    expect(replacement.getClusterLeaves(7, 5, 2, onLeaves)).toBe(replacement);
    await act(async () => {});
    expect(onExpansion.mock.calls).toEqual([[null, 13]]);
    expect(onChildren.mock.calls).toEqual([[null, children]]);
    expect(onLeaves.mock.calls).toEqual([[null, leaves]]);

    const onInvalidLeaves = jest.fn();
    fixture.leaves.mockResolvedValueOnce(
      wrapperFeatureResult([routeQueryFeature, null])
    );
    expect(replacement.getClusterLeaves(7, 5, 2, onInvalidLeaves)).toBe(
      replacement
    );
    await act(async () => {});
    expect(onInvalidLeaves.mock.calls).toEqual([
      [
        expect.objectContaining({
          message: expect.stringContaining("getClusterLeaves"),
        }),
      ],
    ]);

    fixture.clusterZoom.mockResolvedValueOnce(Infinity);
    const onInvalidExpansion = jest.fn();
    expect(replacement.getClusterExpansionZoom(7, onInvalidExpansion)).toBe(
      replacement
    );
    await act(async () => {});
    expect(onInvalidExpansion.mock.calls).toEqual([
      [new Error("Cluster expansion zoom must be a finite number.")],
    ]);

    const onStaleExpansion = jest.fn();
    const onStaleChildren = jest.fn();
    const onStaleLeaves = jest.fn();
    expect(source.getClusterExpansionZoom(7, onStaleExpansion)).toBe(source);
    expect(source.getClusterChildren(7, onStaleChildren)).toBe(source);
    expect(source.getClusterLeaves(7, 5, 2, onStaleLeaves)).toBe(source);
    await act(async () => {});
    for (const callback of [onStaleExpansion, onStaleChildren, onStaleLeaves]) {
      expect(callback.mock.calls).toEqual([
        [
          expect.objectContaining({
            message: expect.stringContaining("no longer mounted"),
          }),
        ],
      ]);
    }

    await view.rerender(scene(1, null));
    expect(original.getSource("routes")).toBeUndefined();
    await expect(replacement.getClusterChildren(7)).rejects.toThrow(
      "no longer mounted"
    );

    const oldWrapper = readNativeTestCallback<[ReturnType<typeof makePress>]>(
      view.getByTestId("wrapper-map").props.onPress
    );
    const completePress = deferRenderedQuery();
    await act(async () => oldWrapper(press));
    await view.rerender(scene(2, 1));
    expect(ref.current).not.toBe(original);
    await act(async () => {
      completeSource(14);
      completePress();
      oldWrapper(press);
    });
    await expect(sourceQuery).resolves.toBe(14);
    expect(onClick).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    const newWrapper = readNativeTestCallback<[ReturnType<typeof makePress>]>(
      view.getByTestId("wrapper-map").props.onPress
    );
    await act(async () => newWrapper(press));
    expect(onClick).toHaveBeenCalledTimes(1);
    const event = onClick.mock.lastCall?.[0];
    expect(event?.lngLat.lng).toEqual(event?.lngLat[0]);
    expect(event?.point.x).toEqual(event?.point[0]);
  });
};
