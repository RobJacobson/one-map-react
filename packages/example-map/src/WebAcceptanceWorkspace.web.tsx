import type { ReactElement } from "react";

import {
  acceptanceScenario,
  webAcceptanceScenarios,
  webAcceptanceUrl,
} from "./acceptance-selection.js";
import type {
  AcceptanceScenario,
  AcceptanceSelection,
} from "./acceptance-selection.js";
import { WebAcceptance } from "./acceptance.web.js";

/**
 * Shared DOM scenario controls for Vite and Metro-powered Expo web.
 *
 * @param props - The explicit backend and scenario selection.
 * @returns The selected development scenario and its controls.
 */
export const WebAcceptanceWorkspace = ({
  backend,
  scenario,
}: AcceptanceSelection): ReactElement => (
  <>
    <WebAcceptance backend={backend} scenario={scenario} />
    <details
      style={{
        position: "fixed",
        bottom: 28,
        left: 8,
        zIndex: 20,
        background: "white",
      }}
    >
      <summary>Acceptance scenarios</summary>
      <button
        type="button"
        onClick={() =>
          window.location.assign(
            webAcceptanceUrl(window.location.href, backend, undefined)
          )
        }
      >
        Basemap
      </button>
      <label>
        Backend{" "}
        <select
          aria-label="Acceptance backend"
          value={backend}
          onChange={(event) =>
            window.location.assign(
              webAcceptanceUrl(
                window.location.href,
                event.target.value === "mapbox" ? "mapbox" : "maplibre",
                scenario
              )
            )
          }
        >
          <option value="maplibre">MapLibre</option>
          <option value="mapbox">Mapbox</option>
        </select>
      </label>
      <label>
        Scenario{" "}
        <select
          aria-label="Acceptance scenario"
          value={scenario}
          onChange={(event) =>
            window.location.assign(
              webAcceptanceUrl(
                window.location.href,
                backend,
                acceptanceScenario(event.target.value)
              )
            )
          }
        >
          {webAcceptanceScenarios(backend).map(renderScenarioOption)}
        </select>
      </label>
    </details>
  </>
);

const renderScenarioOption = (scenario: AcceptanceScenario) => (
  <option key={scenario} value={scenario}>
    {scenario}
  </option>
);
