import * as renderer from "react-map-gl/mapbox";
import type { MapRef } from "react-map-gl/mapbox";

import {
  createWebAcceptance,
  readWebNamedRendering,
} from "./WebAcceptanceScene.js";
import { type Tf09Media, renderMediaLayers } from "./WebTf09Media.js";

/** Exercises selected rendering and TF10 ref paths against the actual attached map. */
export const namedRendering = async (selected: MapRef) => {
  const tf10 = readWebNamedRendering(selected);
  selected.setRain({ density: 0 });
  selected.setSnow({ density: 0 });
  selected.setScaleFactor(1.2);
  return {
    tf10,
    rain: selected.getRain(),
    snow: selected.getSnow(),
    scale: selected.getScaleFactor(),
  };
};

const renderMedia = (media: Tf09Media) => (
  <>
    <renderer.Source
      id="canvas"
      type="canvas"
      canvas={media.canvas}
      animate={false}
      coordinates={media.coordinates}
    >
      <renderer.Layer
        id="canvas-layer"
        type="raster"
        paint={{ "raster-opacity": 1 }}
      />
    </renderer.Source>
    {renderMediaLayers(renderer, media)}
  </>
);

/** Browser acceptance entry for the selected Mapbox or MapLibre renderer. */
export const App = createWebAcceptance({
  backend: "mapbox-web",
  renderer,
  useMap: renderer.useMap,
  namedRendering,
  renderMedia,
});
