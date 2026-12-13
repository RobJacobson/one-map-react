import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  Layer,
  Map as NativeMap,
  MapProvider,
  Marker,
  Source,
  useMap,
} from "one-map-react/mapbox-native";
import type { ReactNode } from "react";
import { expect, test, vi } from "vite-plus/test";

import { createNativeSceneComponents } from "../src/scenarios/native-scene-components.js";
import { NativeTf07FocusedScreen } from "../src/scenarios/NativeTf07FocusedScreen.js";

const fixture = vi.hoisted(() => ({
  move: vi.fn(async () => undefined),
  mapOptions: [] as Array<unknown>,
  mapClicks: new globalThis.Map<
    number,
    (event: { features: ReadonlyArray<object> }) => void
  >(),
  subscribe: () => () => undefined,
  firstZoom: vi.fn(async () => 11),
  secondZoom: vi.fn(async () => 12),
  dimensions: { width: 400, height: 800, scale: 1, fontScale: 1 },
}));
vi.mock("one-map-react/native-extensions", () => ({
  Images: () => null,
  UserLocation: () => null,
}));

vi.mock("one-map-react/mapbox-native", async () => {
  const react = await import("react");
  return {
    MapProvider: ({ children }: { children?: ReactNode }) => children,
    useMap: () => ({}),
    Map: react.forwardRef(
      (
        {
          children,
          options,
          minZoom,
          onClick,
        }: {
          children?: ReactNode;
          options?: unknown;
          minZoom?: number;
          onClick?: (event: { features: ReadonlyArray<object> }) => void;
        },
        ref
      ) => {
        fixture.mapOptions.push(options);
        if (onClick) {
          fixture.mapClicks.set(minZoom ?? 0, onClick);
        }
        react.useImperativeHandle(
          ref,
          () => ({
            easeTo: fixture.move,
            getCenter: async () => [0, 0],
            queryRenderedFeatures: async () => [],
            project: async () => [1, 2],
            getZoom: minZoom === 12 ? fixture.secondZoom : fixture.firstZoom,
          }),
          [minZoom]
        );
        return react.createElement(
          "div",
          { "data-testid": "sdk-map" },
          children
        );
      }
    ),
    Source: ({ children }: { children?: ReactNode }) => children,
    Marker: ({ children }: { children?: ReactNode }) => children,
    Layer: () => null,
  };
});

const nativeSceneComponents = createNativeSceneComponents("mapbox-native", {
  Layer,
  Map: NativeMap,
  MapProvider,
  Marker,
  Source,
  useMap,
});

vi.mock("react-native", async () => {
  const react = await import("react");
  const Parent = ({
    children,
    style,
  }: {
    children?: ReactNode;
    style?: unknown;
  }) =>
    react.createElement(
      "div",
      { "data-layout": JSON.stringify(style) },
      children
    );
  return {
    View: Parent,
    SafeAreaView: Parent,
    Text: Parent,
    Pressable: ({
      children,
      onPress,
      accessibilityLabel,
      disabled,
    }: {
      children?: ReactNode;
      onPress?: () => void;
      accessibilityLabel?: string;
      disabled?: boolean;
    }) =>
      react.createElement(
        "button",
        {
          type: "button",
          onClick: onPress,
          "aria-label": accessibilityLabel,
          disabled,
        },
        children
      ),
    Image: () => null,
    Button: ({ title, onPress }: { title: string; onPress: () => void }) =>
      react.createElement(
        "button",
        { type: "button", onClick: onPress },
        title
      ),
    Platform: { OS: "android" },
    StatusBar: { currentHeight: 0 },
    useWindowDimensions: () => fixture.dimensions,
  };
});

test("focused status updates retain rejection and delayed location ownership; removal retires a stale result", async () => {
  const mounted = render(
    <NativeTf07FocusedScreen components={nativeSceneComponents} />
  );
  expect(fixture.mapOptions).toContainEqual({
    compassPosition: { top: 64, right: 8 },
  });
  expect(fixture.mapOptions).toContainEqual({
    compassPosition: { top: 104, right: 8 },
  });
  expect(
    screen
      .getByRole("button", { name: "Locate me" })
      .parentElement?.getAttribute("data-layout")
  ).toBe(JSON.stringify({ position: "absolute", top: 8, right: 8 }));
  fireEvent.click(screen.getByText("Locate me"));
  await waitFor(() =>
    expect(screen.getByText(/provider-error; provider reject/)).toBeTruthy()
  );
  expect(fixture.move).not.toHaveBeenCalled();

  fireEvent.click(screen.getByText("Delay"));
  fireEvent.click(screen.getByText("Locate me"));
  expect(screen.getByText(/provider-call; provider delay/)).toBeTruthy();
  expect(fixture.move).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByText("Resolve")));
  await waitFor(() =>
    expect(fixture.move).toHaveBeenCalledWith({
      center: [-122.33, 47.62],
      zoom: 14,
    })
  );
  expect(screen.getByText(/provider-location; provider delay/)).toBeTruthy();

  fireEvent.click(screen.getByText("Locate me"));
  fireEvent.click(screen.getByText("Drop locate"));
  await act(async () => fireEvent.click(screen.getByText("Resolve")));
  expect(fixture.move).toHaveBeenCalledTimes(1);
  mounted.unmount();
});

test("screen children retain providers and state across resize and address their own maps", async () => {
  const mounted = render(
    <NativeTf07FocusedScreen components={nativeSceneComponents} />
  );
  const first = screen.getByRole("button", { name: "Map A initial 0" });
  const second = screen.getByRole("button", { name: "Map B initial 0" });
  for (const map of screen.getAllByTestId("sdk-map")) {
    expect(map.contains(first)).toBe(false);
    expect(map.contains(second)).toBe(false);
  }
  fireEvent.click(first);
  await waitFor(() => expect(fixture.firstZoom).toHaveBeenCalledTimes(1));
  expect(fixture.secondZoom).not.toHaveBeenCalled();
  fixture.dimensions = { ...fixture.dimensions, width: 800, height: 400 };
  mounted.rerender(
    <NativeTf07FocusedScreen components={nativeSceneComponents} />
  );
  fireEvent.click(screen.getByText("Theme"));
  expect(screen.getByRole("button", { name: "Map A updated 1" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Map B updated 0" }));
  await waitFor(() => expect(fixture.secondZoom).toHaveBeenCalledTimes(1));
  expect(screen.getByRole("button", { name: "Map B updated 1" })).toBeTruthy();
  mounted.unmount();
});

vi.mock("../src/scenarios/native-viewport.js", () => ({
  measureNativeViewport: async () => ({ x: 0, y: 0, width: 100, height: 100 }),
}));

const focusedFeature = (id: number) => ({
  type: "Feature",
  id,
  properties: { fixture: "tf07-focused" },
  geometry: { type: "Point", coordinates: [1, 2] },
});

test("focused feature activation uses GeoJSON IDs and keeps two map routes independent", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response());
  vi.stubGlobal("fetch", fetch);
  try {
    const view = render(
      <NativeTf07FocusedScreen components={nativeSceneComponents} />
    );
    act(() =>
      fixture.mapClicks.get(0)?.({
        features: [focusedFeature(708), focusedFeature(707)],
      })
    );
    act(() => fixture.mapClicks.get(0)?.({ features: [focusedFeature(707)] }));
    act(() => fixture.mapClicks.get(12)?.({ features: [focusedFeature(42)] }));
    fireEvent.click(screen.getByText("Read focus"));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    const body = fetch.mock.calls[0]?.[1]?.body;
    if (typeof body !== "string") {
      throw new Error("Expected a JSON readback body.");
    }
    const observation: unknown = JSON.parse(body);
    expect(observation).toMatchObject({
      counts: {
        "high-click": 1,
        "a-map-click": 2,
        "vector-click": 1,
        "b-map-click": 1,
        "low-click": 1,
      },
    });
    view.unmount();
  } finally {
    vi.unstubAllGlobals();
  }
});
