import { Button, Host, Picker, Row } from "@expo/ui";
import { NativeAcceptance } from "@one-map/example-map/acceptance-native";
import {
  acceptanceScenario,
  acceptanceScenarios,
} from "@one-map/example-map/acceptance-selection";
import type { AcceptanceScenario } from "@one-map/example-map/acceptance-selection";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { configureMapbox } from "./backends";

const isNativeAcceptanceScenario =
  (backend: "mapbox" | "maplibre") =>
  (value: AcceptanceScenario): boolean =>
    value !== "global-state" &&
    value !== "corrections" &&
    (value !== "tf09-model" || backend === "mapbox");

const renderScenarioChoice = (value: AcceptanceScenario) => (
  <Picker.Item key={value} label={value} value={value} />
);

/** Explicit development launch selection; ordinary startup stays on the basemap. */
export const acceptanceRequested = Boolean(
  process.env.EXPO_PUBLIC_ONE_MAP_SCENARIO
);

/** Native controls and one keyed acceptance map tree, shared by both installed backends. */
export const Acceptance = ({
  token,
  close,
}: {
  readonly token: string;
  readonly close: () => void;
}) => {
  const insets = useSafeAreaInsets();
  const prepareMapbox = useCallback(
    async () => configureMapbox(token),
    [token]
  );
  const initialBackend: unknown =
    process.env.EXPO_PUBLIC_ONE_MAP_ENGINE ?? "maplibre";
  if (initialBackend !== "mapbox" && initialBackend !== "maplibre") {
    throw new Error("Choose mapbox or maplibre.");
  }
  if (initialBackend === "mapbox" && !token) {
    throw new Error(
      "Configure a public Mapbox token before Mapbox acceptance."
    );
  }
  const initialScenario: unknown =
    process.env.EXPO_PUBLIC_ONE_MAP_SCENARIO ?? "tf03";
  if (typeof initialScenario !== "string") {
    throw new Error("Choose a supported acceptance scenario.");
  }
  const [backend, setBackend] = useState<"mapbox" | "maplibre">(initialBackend);
  const [scenario, setScenario] = useState(acceptanceScenario(initialScenario));
  const choices = acceptanceScenarios.filter(
    isNativeAcceptanceScenario(backend)
  );
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Host matchContents>
        <Row>
          <Button label="Basemap" onPress={close} />
          <Picker
            testID="acceptance-backend"
            selectedValue={backend}
            onValueChange={(value) => {
              setBackend(value);
              if (scenario === "tf09-model" && value !== "mapbox") {
                setScenario("tf09");
              }
            }}
          >
            <Picker.Item label="MapLibre" value="maplibre" />
            {token && <Picker.Item label="Mapbox" value="mapbox" />}
          </Picker>
          <Picker
            testID="acceptance-scenario"
            selectedValue={scenario}
            onValueChange={setScenario}
          >
            {choices.map(renderScenarioChoice)}
          </Picker>
        </Row>
      </Host>
      <NativeAcceptance
        backend={backend}
        scenario={scenario}
        prepareMapbox={prepareMapbox}
      />
    </View>
  );
};
