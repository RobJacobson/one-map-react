import type { ReactElement } from "react";

import { routes } from "./map-fixture.js";
import type {
  NativeSceneComponents,
  WebSceneComponents,
} from "./scene-components.js";

/**
 * Draws the Seattle route with the backend selected by the host.
 *
 * @param props - Selected source and layer components.
 * @returns The route source and its line layer.
 */
export const renderRouteSource = ({
  Source,
  Layer,
}: Pick<
  NativeSceneComponents | WebSceneComponents,
  "Source" | "Layer"
>): ReactElement => (
  <Source id="routes" type="geojson" data={routes}>
    <Layer
      id="route-line"
      type="line"
      paint={{ "line-color": "#2563eb", "line-width": 3 }}
      layout={{ "line-cap": "round" }}
    />
  </Source>
);
