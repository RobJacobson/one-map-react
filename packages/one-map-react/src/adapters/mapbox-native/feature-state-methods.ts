import type { MapView } from "@rnmapbox/maps";
import type { ComponentRef } from "react";

import type { FeatureStateMethods } from "../../contracts/index.js";
import {
  assertFeatureIdentifier,
  copyValidatedFeatureState,
  featureStateFromWrapper,
} from "../shared/index.js";

type MapViewState = Pick<
  ComponentRef<typeof MapView>,
  "setFeatureState" | "removeFeatureState"
> & {
  getFeatureState(
    ...args: Parameters<MapView["getFeatureState"]>
  ): Promise<object | null | undefined>;
};

/**
 * Validates and copies bridge arguments before dispatch to the attached map.
 *
 * @param getMap - Resolves the current map ref or throws when detached.
 * @returns Feature-state methods for this map.
 */
export const createMapboxFeatureStateMethods = (
  getMap: () => MapViewState
): FeatureStateMethods => ({
  setFeatureState: async (identifier, state) => {
    const [featureId, sourceId, sourceLayerId] = toFeatureArgs(identifier);
    const mutableState = copyValidatedFeatureState(state);

    await getMap().setFeatureState(
      featureId,
      mutableState,
      sourceId,
      sourceLayerId
    );
  },
  getFeatureState: async (identifier) => {
    const [featureId, sourceId, sourceLayerId] = toFeatureArgs(identifier);

    return featureStateFromWrapper(
      await getMap().getFeatureState(featureId, sourceId, sourceLayerId)
    );
  },
  removeFeatureState: async (identifier, key) => {
    const [featureId, sourceId, sourceLayerId] = toFeatureArgs(identifier);

    await getMap().removeFeatureState(
      featureId,
      key ?? null,
      sourceId,
      sourceLayerId
    );
  },
});

const toFeatureArgs = (identifier: unknown) => {
  const { id, source, sourceLayer } = assertFeatureIdentifier(identifier);
  return [String(id), source, sourceLayer ?? null] as const;
};
