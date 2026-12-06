import {
  Layer,
  Map as NativeMap,
  MapProvider,
  Marker,
  Source,
  useMap,
  type NativeMapProps,
  WrapperLocationManager,
  WrapperOfflineManager,
  NativeUserLocation,
} from "one-map-react/maplibre-native";

import type { AcceptanceScenario } from "../acceptance-selection.js";
import { createMaplibreOfflineCommands } from "./maplibre-offline-commands.js";
import { createMaplibreSnapshot } from "./maplibre-snapshot.js";
import {
  acquireNativeLocation,
  requestNativeLocationPermission,
} from "./native-location.js";
import { createNativeSceneComponents } from "./native-scene-components.js";
import { NativeAcceptanceScene } from "./NativeAcceptanceScene.js";
import { sharedOfflineOperations } from "./offline-command-factory.js";

const toPackSummary = (pack: {
  id: string;
  metadata: unknown;
}): { id: string; metadata: unknown } => ({
  id: pack.id,
  metadata: pack.metadata,
});

// Destructive operations are only invoked by the isolated pending acceptance scope.
const offlineOperations = {
  ...sharedOfflineOperations(WrapperOfflineManager),
  "storage-packs": async () =>
    (await WrapperOfflineManager.getPacks()).map(toPackSummary),
};

const getCurrentPosition = (signal?: AbortSignal, timeoutMs?: number) =>
  acquireNativeLocation(WrapperLocationManager, "maplibre", signal, timeoutMs);
const requestLocationPermission = () =>
  requestNativeLocationPermission(() =>
    WrapperLocationManager.requestPermissions()
  );

const components = createNativeSceneComponents("maplibre-native", {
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
    doubleTap={true}
    ornaments={tf07Ornaments}
    services={services}
  />
);

const services = {
  createSnapshot: createMaplibreSnapshot,
  getCurrentPosition,
  requestLocationPermission,
  getLocationDiagnostic: () => WrapperLocationManager.getCurrentPosition(),
  offlineOperations,
  createOfflineCommands: createMaplibreOfflineCommands,
  nativePuck: <NativeUserLocation />,
};

// Native scale units and appearance belong to the selected SDK.
// Leave the top-left corner clear for the application location button.
const tf07Ornaments = {
  scaleBar: true,
  scaleBarPosition: { top: 64, left: 8 },
  compassPosition: { top: 148, right: 8 },
} satisfies NativeMapProps["options"];
