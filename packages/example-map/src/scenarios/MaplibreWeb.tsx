import type { CanvasSource } from "maplibre-gl";
import { useEffect, useEffectEvent } from "react";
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
} from "react-map-gl/maplibre";
import type { MapRef } from "react-map-gl/maplibre";

import { GlobalStateApp } from "./GlobalStateApp.js";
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
      "setGlobalStateProperty" | "setSky" | "getGlobalState" | "getSky"
    >
) => {
  const tf10 = readWebNamedRendering(selected);
  selected.setGlobalStateProperty("rendering-fixture", 9009);
  selected.setSky({ "sky-color": "#112233" });
  return {
    tf10,
    globalState: selected.getGlobalState(),
    sky: selected.getSky(),
  };
};

const renderMedia = (media: Tf09Media) => (
  <>
    <CanvasFixture canvas={media.canvas} coordinates={media.coordinates} />
    {renderMediaLayers(renderer, media)}
  </>
);

const CanvasFixture = ({
  canvas,
  coordinates,
}: Pick<Tf09Media, "canvas" | "coordinates">) => {
  const map = useMap().current?.getMap();
  const currentCoordinates = useEffectEvent(() => coordinates);
  useEffect(() => {
    if (!map) {
      return;
    }
    const mount = () => {
      if (!map.isStyleLoaded() || map.getSource("canvas")) {
        return;
      }
      map.addSource("canvas", {
        type: "canvas",
        canvas,
        animate: false,
        coordinates: currentCoordinates(),
      });
      map.addLayer({
        id: "canvas-layer",
        type: "raster",
        source: "canvas",
        paint: { "raster-opacity": 1 },
      });
    };
    map.on("styledata", mount);
    map.on("idle", mount);
    mount();
    return () => {
      map.off("styledata", mount);
      map.off("idle", mount);
      if (map.getLayer("canvas-layer")) {
        map.removeLayer("canvas-layer");
      }
      if (map.getSource("canvas")) {
        map.removeSource("canvas");
      }
    };
  }, [map, canvas]);
  useEffect(() => {
    map?.getSource<CanvasSource>("canvas")?.setCoordinates(coordinates);
  }, [map, coordinates]);
  return null;
};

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
  backend: "maplibre-web",
  renderer,
  useMap,
  namedRendering,
  renderMedia,
  globalStateScene: GlobalStateApp,
});
