import type { MapRef } from "../src/contracts/index.js";

const unexpectedCall = (): never => {
  throw new Error("Unexpected call to an unconfigured map fixture method.");
};

/**
 * Builds a native map handle with only the requested fixture behavior.
 *
 * @param overrides - Methods exercised by the test.
 * @returns A complete map ref whose unconfigured operations fail immediately.
 */
export const mockMapRef = (overrides: Partial<MapRef>): MapRef => ({
  queryTerrainElevation: unexpectedCall,
  jumpTo: unexpectedCall,
  easeTo: unexpectedCall,
  flyTo: unexpectedCall,
  fitBounds: unexpectedCall,
  zoomTo: unexpectedCall,
  stop: unexpectedCall,
  getCenter: unexpectedCall,
  getZoom: unexpectedCall,
  getBearing: unexpectedCall,
  getPitch: unexpectedCall,
  getPadding: unexpectedCall,
  getBounds: unexpectedCall,
  getMinZoom: unexpectedCall,
  getMaxZoom: unexpectedCall,
  getMaxBounds: unexpectedCall,
  project: unexpectedCall,
  unproject: unexpectedCall,
  queryRenderedFeatures: unexpectedCall,
  querySourceFeatures: unexpectedCall,
  setFeatureState: unexpectedCall,
  getFeatureState: unexpectedCall,
  removeFeatureState: unexpectedCall,
  resize: unexpectedCall,
  ...overrides,
});
