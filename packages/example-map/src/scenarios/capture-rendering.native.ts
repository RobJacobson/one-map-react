import type { MapRef } from "one-map-react";
import type { NativeAdvancedMapRef as MapboxNativeRef } from "one-map-react/mapbox-native";
import type { NativeAdvancedMapRef as MaplibreNativeRef } from "one-map-react/maplibre-native";

type SnapshotWrapper =
  | Pick<Awaited<ReturnType<MapboxNativeRef["getWrapperMap"]>>, "takeSnap">
  | Pick<
      Awaited<ReturnType<MaplibreNativeRef["getWrapperMap"]>>,
      "createStaticMapImage"
    >;

interface SnapshotMap {
  getWrapperMap(): Promise<SnapshotWrapper>;
}

interface ObservationImage {
  uri: string;
}

/**
 * Reads the selected renderer for the example harness; inclusion follows that SDK.
 *
 * @param backend - Backend selected by the application's shell.
 * @param map - Current ref, checked before borrowing its wrapper.
 * @param output - Harness transport; browser observations use data URLs.
 * @returns URI consumed by the harness's PNG observer.
 */
export const captureRendering = async (
  backend: string,
  map: MapRef | SnapshotMap | null,
  output: "data-url" | "file" = "data-url"
): Promise<ObservationImage> => {
  if (!map) {
    throw new Error("Observation map is not attached.");
  }
  if (backend !== "mapbox-native" && backend !== "maplibre-native") {
    throw new Error(`Unknown observation backend: ${backend}`);
  }
  if (!isSnapshotMap(map)) {
    throw new Error("Observation map does not expose its native wrapper.");
  }
  const wrapper = await map.getWrapperMap();
  let image: string;
  if (backend === "mapbox-native" && "takeSnap" in wrapper) {
    image = await wrapper.takeSnap(output === "file");
  } else if (
    backend === "maplibre-native" &&
    "createStaticMapImage" in wrapper
  ) {
    image = await wrapper.createStaticMapImage({
      output: output === "file" ? "file" : "base64",
    });
  } else {
    throw new Error("Observation wrapper does not match the selected backend.");
  }
  return observationImageUri(image, output);
};

// Native entry handles expose the wrapper, while the portable MapRef omits it.
const isSnapshotMap = (map: MapRef | SnapshotMap): map is SnapshotMap =>
  "getWrapperMap" in map && typeof map.getWrapperMap === "function";

/**
 * Adapts native output only for this application's PNG observer transport.
 * @param image - Unchanged SDK result.
 * @param output - Transport chosen by this application.
 * @returns URI the observer can read, without checking format or dimensions.
 */
export const observationImageUri = (
  image: string,
  output: "data-url" | "file"
): ObservationImage => {
  // The harness reads file URLs and PNG data URLs, while native SDKs may return bare paths/base64.
  if (output === "file") {
    return {
      uri: image.startsWith("/")
        ? `file://${image.split("/").map(encodeURIComponent).join("/")}`
        : image,
    };
  }
  return {
    uri: image.startsWith("data:") ? image : `data:image/png;base64,${image}`,
  };
};
