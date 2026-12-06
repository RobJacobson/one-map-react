import * as renderer from "react-map-gl/mapbox";
import type { MapRef } from "react-map-gl/mapbox";

import {
  createWebAcceptance,
  readWebNamedRendering,
} from "./WebAcceptanceScene.js";
import type { Tf09Media } from "./WebTf09Media.js";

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

const shiftVideoCoordinate = ([
  longitude,
  latitude,
]: Tf09Media["coordinates"][number]): [number, number] => [
  longitude,
  latitude - 25,
];

const renderMedia = ({ canvas, urls, coordinates, custom }: Tf09Media) => (
  <>
    <renderer.Source
      id="canvas"
      type="canvas"
      canvas={canvas}
      animate={false}
      coordinates={coordinates}
    >
      <renderer.Layer
        id="canvas-layer"
        type="raster"
        paint={{ "raster-opacity": 1 }}
      />
    </renderer.Source>
    <renderer.Source
      id="video"
      type="video"
      urls={urls}
      coordinates={
        coordinates.map(shiftVideoCoordinate) as Tf09Media["coordinates"]
      }
    >
      <renderer.Layer id="video-layer" type="raster" />
    </renderer.Source>
    <renderer.Layer id="custom" type="custom" renderingMode="2d" {...custom} />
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
