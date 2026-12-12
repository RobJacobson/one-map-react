import {
  Layer,
  Map as NativeMap,
  MapProvider,
  Marker,
  Source,
  useMap,
  WrapperLocationManager,
  WrapperOfflineManager,
  offlineManagerLegacy,
  TileStore,
  CustomLocationProvider,
  LocationPuck,
} from "one-map-react/mapbox-native";
import type { NativeMapProps } from "one-map-react/mapbox-native";
import { NativeModules } from "react-native";

import type { AcceptanceScenario } from "../acceptance-selection.js";
import { createMapboxOfflineCommands } from "./mapbox-offline-commands.js";
import { createMapboxSnapshot } from "./mapbox-snapshot.js";
import {
  acquireNativeLocation,
  requestNativeLocationPermission,
} from "./native-location.js";
import { createNativeSceneComponents } from "./native-scene-components.js";
import { NativeAcceptanceScene } from "./NativeAcceptanceScene.js";
import { NativeModelScene } from "./NativeModelScene.js";
import type { RunnerCommandValue } from "./use-runner-commands.js";

/** Uses the wrapper's SDK network switch while keeping test transport available. */
const setNetworkConnected = async (connected: boolean): Promise<boolean> => {
  const module: unknown = NativeModules.RNMBXModule;
  if (
    !module ||
    typeof module !== "object" ||
    !("setConnected" in module) ||
    typeof module.setConnected !== "function"
  ) {
    throw new Error("RNMapbox network module is unavailable.");
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The installed RNMapbox bridge exposes this command under RNMBXModule.
  const network = module as {
    setConnected(connected: boolean): Promise<boolean>;
  };
  return network.setConnected(connected);
};

const toLegacyPackSummary = (pack: { name: string; metadata: unknown }) => ({
  name: pack.name,
  metadata: pack.metadata,
});

// Destructive operations are only invoked by the isolated pending acceptance scope.
const offlineOperations = {
  "ambient-invalidate": () => WrapperOfflineManager.invalidateAmbientCache(),
  "ambient-clear": () => WrapperOfflineManager.clearAmbientCache(),
  "ambient-size": () =>
    WrapperOfflineManager.setMaximumAmbientCacheSize(16 * 1024 * 1024),
  "merge-missing": () =>
    WrapperOfflineManager.mergeOfflineRegions("/tf08-missing.db"),
  "merge-valid": (value: RunnerCommandValue) =>
    WrapperOfflineManager.mergeOfflineRegions(String(value.path)),
  "storage-packs": async () =>
    (await offlineManagerLegacy.getPacks()).map(toLegacyPackSummary),
  migrate: () => WrapperOfflineManager.migrateOfflineCache(),
  "tile-limit": () => WrapperOfflineManager.setTileCountLimit(1000),
  throttle: () => WrapperOfflineManager.setProgressEventThrottle(300),
  reset: () => WrapperOfflineManager.resetDatabase(),
  packs: async () => (await WrapperOfflineManager.getPacks()).length,
  quota: async () =>
    (await TileStore.shared()).setOption("disk-quota", "Maps", 8 * 1024 * 1024),
  "legacy-list": async () => (await offlineManagerLegacy.getPacks()).length,
  "legacy-migrate": () => offlineManagerLegacy.migrateOfflineCache(),
  "legacy-limit": () => offlineManagerLegacy.setTileCountLimit(1000),
  "legacy-reset": () => offlineManagerLegacy.resetDatabase(),
  "legacy-create": async () => {
    await offlineManagerLegacy.createPack({
      name: "tf08-legacy-pending",
      styleURL: "http://127.0.0.1:8798/style.json",
      bounds: [
        [10, 10],
        [-10, -10],
      ],
      minZoom: 0,
      maxZoom: 0,
    });
    return readLegacyPackName();
  },
  "legacy-status": async () =>
    (await offlineManagerLegacy.getPack("tf08-legacy-pending"))?.status(),
  "legacy-pause": async () =>
    (await offlineManagerLegacy.getPack("tf08-legacy-pending"))?.pause(),
  "legacy-resume": async () =>
    (await offlineManagerLegacy.getPack("tf08-legacy-pending"))?.resume(),
  "legacy-invalidate": () =>
    offlineManagerLegacy.invalidatePack("tf08-legacy-pending"),
  "legacy-delete": async () => {
    await offlineManagerLegacy.deletePack("tf08-legacy-pending");
    return (await readLegacyPackName()) ?? null;
  },
};

const readLegacyPackName = async (): Promise<string | undefined> => {
  const name: unknown = (
    await offlineManagerLegacy.getPack("tf08-legacy-pending")
  )?.name;
  return typeof name === "string" ? name : undefined;
};

const getCurrentPosition = (signal?: AbortSignal, timeoutMs?: number) =>
  acquireNativeLocation(WrapperLocationManager, "mapbox", signal, timeoutMs);
const requestLocationPermission = () => requestNativeLocationPermission();

const components = createNativeSceneComponents("mapbox-native", {
  Map: NativeMap,
  Source,
  Layer,
  Marker,
  MapProvider,
  useMap,
});

export const App = ({
  scenario,
}: {
  readonly scenario: AcceptanceScenario;
}) => (
  <NativeAcceptanceScene
    scenario={scenario}
    components={components}
    doubleTap={false}
    ornaments={tf07Ornaments}
    services={services}
    modelScene={NativeModelScene}
  />
);

const services = {
  createSnapshot: createMapboxSnapshot,
  getCurrentPosition,
  requestLocationPermission,
  getLocationDiagnostic: () => WrapperLocationManager.getLastKnownLocation(),
  setNetworkConnected,
  offlineOperations,
  createOfflineCommands: createMapboxOfflineCommands,
  nativePuck: (
    <>
      <CustomLocationProvider coordinate={[-122.34, 47.615]} />
      <LocationPuck puckBearingEnabled={false} />
    </>
  ),
};

// Native scale units and appearance belong to the selected SDK.
const tf07Ornaments = {
  scaleBarEnabled: true,
  scaleBarPosition: { top: 64, left: 8 },
  compassPosition: { top: 148, right: 8 },
} satisfies NativeMapProps["options"];
