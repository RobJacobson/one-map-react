import {
  AttributionControl,
  FullscreenControl,
  GeolocateControl,
  Layer,
  Map as WebMap,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  Source,
  useMap,
} from "react-map-gl/mapbox";
import type { MapRef } from "react-map-gl/mapbox";

import {
  createWebAcceptance,
  readWebNamedRendering,
} from "./WebAcceptanceScene.js";
import type { WebNamedMap } from "./WebAcceptanceScene.js";
import { renderMediaLayers } from "./WebTf09Media.js";
import type { Tf09Media } from "./WebTf09Media.js";

/** Exercises selected rendering and TF10 ref paths against the actual attached map. */
export const namedRendering = async (
  selected: WebNamedMap &
    Pick<
      MapRef,
      | "setRain"
      | "setSnow"
      | "setScaleFactor"
      | "getRain"
      | "getSnow"
      | "getScaleFactor"
    >
) => {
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
    <Source
      id="canvas"
      type="canvas"
      canvas={media.canvas}
      animate={false}
      coordinates={media.coordinates}
    >
      <Layer id="canvas-layer" type="raster" paint={{ "raster-opacity": 1 }} />
    </Source>
    {renderMediaLayers(renderer, media)}
  </>
);

const renderer = {
  AttributionControl,
  FullscreenControl,
  get GeolocateControl() {
    return GeolocateControl;
  },
  Layer,
  Map: WebMap,
  Marker,
  NavigationControl,
  get Popup() {
    return Popup;
  },
  ScaleControl,
  Source,
};

/** Browser acceptance entry for the selected Mapbox or MapLibre renderer. */
export const App = createWebAcceptance({
  backend: "mapbox-web",
  renderer,
  useMap,
  namedRendering,
  renderMedia,
});
