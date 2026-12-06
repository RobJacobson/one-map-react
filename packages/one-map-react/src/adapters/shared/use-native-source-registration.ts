import type { Context, RefObject } from "react";
import { useContext, useLayoutEffect, useRef } from "react";

import type { NativeSourceRegistry } from "./native-source-registry.js";

/**
 * Registers the source for the lifetime of its ID in the current map.
 *
 * @param context - Registry for the selected map.
 * @param id - Source ID within the map.
 * @param toRegistration - Stable mapper from wrapper ref to registry entry.
 * @returns Ref to attach to the wrapper source.
 */
export const useNativeSourceRegistration = <Ref, Source, GeoJsonRef>(
  context: Context<NativeSourceRegistry<Source, GeoJsonRef> | null>,
  id: string,
  toRegistration: (ref: Ref) => Source
): RefObject<Ref | null> => {
  const registry = useContext(context);
  const sourceRef = useRef<Ref>(null);
  useLayoutEffect(
    () =>
      registry?.register(id, () => {
        // The wrapper can refresh its imperative handle on a later render.
        const ref = sourceRef.current;
        return ref === null ? undefined : toRegistration(ref);
      }),
    [registry, id, toRegistration]
  );
  return sourceRef;
};
