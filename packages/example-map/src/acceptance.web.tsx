import type { AcceptanceSelection } from "./acceptance-selection.js";
import { App as MapboxAcceptance } from "./scenarios/MapboxWeb.js";
import { App as MaplibreAcceptance } from "./scenarios/MaplibreWeb.js";

/**
 * Renders the existing DOM scenario with its selected renderer probes.
 * @param props - The explicit backend and scenario selection.
 * @returns The selected development scenario and its controls.
 */
export const WebAcceptance = ({ backend, scenario }: AcceptanceSelection) => {
  if (scenario === "tf07-retained") {
    throw new Error("tf07-retained requires a native acceptance host.");
  }
  return backend === "mapbox" ? (
    <MapboxAcceptance key={`${backend}:${scenario}`} scenario={scenario} />
  ) : (
    <MaplibreAcceptance key={`${backend}:${scenario}`} scenario={scenario} />
  );
};
