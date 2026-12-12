import type { ExampleBackend } from "./use-example-map.js";

/** Development scenarios retained from the renderer acceptance suites. */
export const acceptanceScenarios = [
  "tf03",
  "tf04",
  "corrections",
  "tf05",
  "tf06",
  "tf06-lifetimes",
  "tf07",
  "tf07-focused",
  "tf07-retained",
  "tf08",
  "tf08-storage",
  "tf09",
  "tf09-model",
  "global-state",
] as const;

/** One development acceptance scenario. */
export type AcceptanceScenario = (typeof acceptanceScenarios)[number];

/** Explicit backend and scenario chosen by a development shell. */
export interface AcceptanceSelection {
  /** Installed backend whose original acceptance probes should run. */
  readonly backend: ExampleBackend;
  /** One isolated scenario tree; replacement retires the previous tree. */
  readonly scenario: AcceptanceScenario;
}

/**
 * Validates scenario input before any renderer is created.
 *
 * @param value - Explicit scenario name from a development control or launch setting.
 * @returns The supported scenario.
 * @throws Error when the scenario is unknown.
 */
export const acceptanceScenario = (value: string): AcceptanceScenario => {
  const scenario = acceptanceScenarios.find((candidate) => candidate === value);
  if (!scenario) {
    throw new Error(`Unknown acceptance scenario: ${value}`);
  }
  return scenario;
};

/**
 * Lists the scenarios offered by the web development controls.
 *
 * @param backend - Backend used to run the scenario.
 * @returns Scenarios that run on the selected web backend, in menu order.
 */
export const webAcceptanceScenarios = (
  backend: ExampleBackend
): ReadonlyArray<AcceptanceScenario> => {
  const isAvailableOnWeb = (scenario: AcceptanceScenario) =>
    scenario !== "tf06-lifetimes" &&
    scenario !== "tf07-retained" &&
    scenario !== "tf08-storage" &&
    scenario !== "tf09-model" &&
    (scenario !== "global-state" || backend === "maplibre");

  return acceptanceScenarios.filter(isAvailableOnWeb);
};

interface WebAcceptanceSelection {
  readonly backend: ExampleBackend;
  readonly scenario: AcceptanceScenario | undefined;
}

/**
 * Reads the explicit workspace query while preserving existing runner queries.
 * The transport query key remains `engine` for stable URLs.
 *
 * @param search - Browser location search string.
 * @returns The selected backend and scenario, or an undefined scenario for the basemap.
 * @throws Error when the backend or scenario is unknown.
 */
export const webAcceptanceSelection = (
  search: string
): WebAcceptanceSelection => {
  const query = new URLSearchParams(search);
  const backend = query.get("engine") ?? "maplibre";
  if (backend !== "mapbox" && backend !== "maplibre") {
    throw new Error("Choose mapbox or maplibre.");
  }

  const requested = query.get("scenario");
  if (requested === "basemap") {
    return { backend, scenario: undefined };
  }

  const scenario = requested || legacyScenario(query);
  return {
    backend,
    scenario: scenario ? acceptanceScenario(scenario) : undefined,
  };
};

/**
 * Replaces legacy query selectors with one supported workspace selection.
 * Writes the transport query key `engine` for stable URLs.
 *
 * @param href - Current browser URL.
 * @param backend - Destination backend.
 * @param scenario - Destination scenario, or undefined for the basemap.
 * @returns The next browser URL with the hash and unrelated parameters preserved.
 */
export const webAcceptanceUrl = (
  href: string,
  backend: ExampleBackend,
  scenario: AcceptanceScenario | undefined
): string => {
  const url = new URL(href);
  url.searchParams.delete("scenario");
  for (const key of legacyScenarioKeys) {
    url.searchParams.delete(key);
  }
  url.searchParams.set("engine", backend);
  if (scenario) {
    url.searchParams.set(
      "scenario",
      scenario === "global-state" && backend === "mapbox" ? "tf09" : scenario
    );
  }
  return url.href;
};

/** Resolves old runner queries in their original precedence order. */
const legacyScenario = (query: URLSearchParams) => {
  let scenario: string | undefined;
  for (const family of legacyScenarioKeys) {
    const value = query.get(family);
    if (value) {
      scenario =
        value === "corrections" || value === "global-state" ? value : family;
    }
  }
  return scenario;
};

const legacyScenarioKeys = [
  "tf03",
  "tf04",
  "tf05",
  "tf06",
  "tf07",
  "tf07-focused",
  "tf08",
  "tf09",
  "tf10",
] as const;
