import { lazy, Suspense, useEffect, useState } from "react";
import { Text } from "react-native";

import type { AcceptanceSelection } from "./acceptance-selection.js";
import { observeAcceptanceCamera } from "./scenarios/tf10-camera-observer.js";

const MapboxAcceptance = lazy(() =>
  import("./scenarios/MapboxNative.js").then((module) => ({
    default: module.App,
  }))
);
const MaplibreAcceptance = lazy(() =>
  import("./scenarios/MaplibreNative.js").then((module) => ({
    default: module.App,
  }))
);

/**
 * Mounts one native scenario at a time inside the shared dual-backend application.
 * @param props - The explicit backend and scenario selection.
 * @returns The selected development scenario and its controls.
 */
export const NativeAcceptance = (
  props: AcceptanceSelection & {
    readonly prepareMapbox?: () => Promise<void>;
  }
) => <NativeScenario key={`${props.backend}:${props.scenario}`} {...props} />;

const NativeScenario = ({
  backend,
  scenario,
  prepareMapbox,
}: Parameters<typeof NativeAcceptance>[0]) => {
  const [prepared, setPrepared] = useState(false);
  const [failure, setFailure] = useState<Error>();
  useEffect(() => {
    let active = true;
    let stop = () => {};
    const prepare = async () => {
      try {
        if (backend === "mapbox") {
          await prepareMapbox?.();
        }
        if (!active) {
          return;
        }
        // Match the adapter's import condition to avoid duplicate SDK view registration.
        const cameras =
          scenario === "tf09"
            ? {
                [backend]: (backend === "mapbox"
                  ? await import("@rnmapbox/maps")
                  : await import("@maplibre/maplibre-react-native")
                ).Camera,
              }
            : {};
        if (!active) {
          return;
        }
        stop = observeAcceptanceCamera(scenario, backend, cameras);
        setPrepared(true);
      } catch (error) {
        if (active) {
          setFailure(error instanceof Error ? error : new Error(String(error)));
        }
      }
    };
    void prepare();
    return () => {
      active = false;
      stop();
    };
  }, [backend, scenario, prepareMapbox]);
  if (failure) {
    throw failure;
  }
  if (!prepared) {
    return null;
  }
  if (scenario === "global-state" || scenario === "corrections") {
    throw new Error(`${scenario} is a web acceptance scenario.`);
  }
  if (scenario === "tf09-model" && backend !== "mapbox") {
    throw new Error("The selected model fixture requires native Mapbox.");
  }
  return (
    <Suspense fallback={<Text>Loading acceptance scenario…</Text>}>
      {backend === "mapbox" ? (
        <MapboxAcceptance scenario={scenario} />
      ) : (
        <MaplibreAcceptance scenario={scenario} />
      )}
    </Suspense>
  );
};
