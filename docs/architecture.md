# Library boundary

one-map-react lets an application share a map screen across web, iOS, and Android. The application chooses the renderer in platform imports. Web imports stock react-map-gl. Native imports `one-map-react/mapbox-native` or `one-map-react/maplibre-native`. The [package guide](../packages/one-map-react/README.md) covers install, imports, patches, and current limitations. The [vessel screen](../packages/example-map/reference/VesselMap.tsx) compiles the same calls against all four choices.

Browser convenience entries re-export react-map-gl. A browser application can omit this package.

## What the library owns

The [RNMapbox entry](../packages/one-map-react/src/mapbox-native.tsx) and the [MapLibre React Native entry](../packages/one-map-react/src/maplibre-native.tsx) bind their backend to the [shared native components and hooks](../packages/one-map-react/src/facade/native-map.tsx). `MapProvider` owns named lookup for its entry. The [mounted map](../packages/one-map-react/src/facade/MountedMap.tsx) owns its renderer attachment, stable `useMap()` handle, and common callbacks. The handle forwards each call to the current attachment. Readiness belongs to the concrete map that reported its load. A replacement starts unloaded. MapLibre React Native camera commands can run inside the replacement map’s `onLoad` callback.

Camera converters translate desktop camera inputs for RNMapbox and MapLibre React Native. Each map captures its initial bounds and fit padding when it mounts. Initial settings, later targets, and observed movement have separate lifetimes. `viewState` applies a changed camera target. If a gesture moves the camera, changing only the padding preserves the observed position. The strict `controlledCamera` capability is not offered. See the [RNMapbox converter](../packages/one-map-react/src/adapters/mapbox-native/convert-camera.ts) and the [MapLibre converter](../packages/one-map-react/src/adapters/maplibre-native/convert-camera.ts).

Each native map owns its source registry. The [shared registry](../packages/one-map-react/src/adapters/shared/native-source-registry.ts) keeps the replacement when an old source registration with the same ID cleans up. The [cluster helper](../packages/one-map-react/src/adapters/shared/native-clusters.ts) caches one GeoJSON handle per registration and normalizes cluster results for both backends. Consumers query clusters through the handle returned by `map.getSource(id)`.

Each filtered native tap starts a feature query immediately. The map delivers clicks and query errors in tap order, so a pending query delays later taps on that map. Detaching the map discards its pending callbacks. A replacement map can deliver taps immediately. See [click delivery](../packages/one-map-react/src/facade/use-map-interactions.ts).

Both adapters render through the [shared native host](../packages/one-map-react/src/adapters/shared/native-map-host.tsx). It measures the viewport and mounts the portal host for live marker children. The [marker overlay](../packages/one-map-react/src/adapters/shared/native-marker-overlay.tsx) keeps those children in the React tree through `react-native-teleport`. It projects the marker when the map loads or its camera, viewport, or marker coordinates change. On map replacement it hides the old position and ignores late results from the previous map.

`Images` and `UserLocation` are exported from `one-map-react/native-extensions`. On web, the application registers style images through the selected SDK and draws a supplied location with a marker or a GeoJSON layer.

## What the application owns

The application owns credentials, host layout, browser CSS, permissions, location acquisition, offline packs, snapshots, and screen controls. Selected SDK operations use `getWrapperMap()` or a direct SDK import. Offline, snapshot, and location managers stay on the selected native entry. The application owns their policy, cleanup, and storage.

The Vite and Expo apps import the shared example package. Backend-specific example modules supply renderer components and services to the shared [web acceptance scene](../packages/example-map/src/scenarios/WebAcceptanceScene.tsx) and [native acceptance scene](../packages/example-map/src/scenarios/NativeAcceptanceScene.tsx).

## Native fit cap

Native `fitBounds` rejects a supplied `maxZoom`, including `0`. Web forwards the option. The capped fit belongs in the upstream wrappers, which calculate the camera before it moves. The adapters keep rejecting the option until those wrappers accept it. A temporary map-wide zoom limit would also change gestures and later commands.

## Native repairs

Each release targets one exact version of each React Native wrapper. This release targets [RNMapbox 10.3.19](https://github.com/rnmapbox/maps/tree/ab9322d8e3bb1db3f3080049f9de816898c2bef7) and [MapLibre React Native 11.5.1](https://github.com/maplibre/maplibre-react-native/tree/6941f96d1c7bc0e52847663d46935dc43e3ce2ab). The package guide lists the patch files and SDK pins. Start the next upgrade from pristine npm packages and recheck the rows below.

| Area | Repair still required on these versions | Routine evidence |
| --- | --- | --- |
| Camera limits | Both wrappers restore removed zoom limits and apply replacement ranges before a new camera target. MapLibre React Native also clears removed geographic bounds on both platforms. | [Zoom limits and bounds](../tests/peers/camera-bounds-reset.test.mjs) |
| Camera updates and events | RNMapbox iOS releases location following before a new target and exports the immediate mode its JS wrapper reads. RNMapbox Android keeps a separate event cache per view. MapLibre React Native applies padding-only stops on Android and clears a released camera stop on iOS. | [RNMapbox dispatch and follow](../tests/peers/camera-mode.test.mjs), [Android padding](../tests/peers/camera-bounds-reset.test.mjs), [MapLibre iOS camera updates](../tests/peers/camera-intent.test.ts) |
| Styles and sources | RNMapbox now decodes Swift light colors upstream. Keep RNMapbox terrain disable and elevation result handling, explicit Android feature-state errors, and MapLibre detached-view rejection. | [Color conversion](../tests/peers/light-color.test.mjs), [terrain and declarations](../tests/peers/terrain.test.mjs), [source lifetimes](../tests/peers/source-lifetime.test.mjs) |
| Images | RNMapbox iOS removes registered images on view removal upstream. Both peers still need guards against late image writes after replacement or teardown. | [Image ownership and patch verification](../tests/peers/patches.test.mjs) |
| Annotation taps | RNMapbox marks a deselection caused by tapping the selected annotation again. The marker can deliver that click without remounting its children or treating a tap elsewhere as a marker click. | [Native selection events](../tests/peers/rnmapbox-marker-selection.test.ts), [marker lifecycle](../packages/one-map-react/tests/tf07-ui.native.test.tsx) |
| Selected SDK operations | The wrappers still need repairs for offline pack status, storage operations, snapshot handling, and RNMapbox custom-location observer replay. These paths are reachable through the selected native APIs. | [Offline and snapshot coverage](../tests/peers/patches.test.mjs), [offline status](../tests/peers/offline-status.test.mjs), [location replay](../tests/peers/location-observer.test.mjs) |
| Consumer builds | Both pristine wrappers generate the same map-view protocol names. Keep the RNMapbox codegen rename and the declaration fixes required by isolated NodeNext consumers. | [Dual codegen](../tests/example/native-codegen.test.mjs), [packed peer checks](../tests/package/peers.test.mjs) |
| Layer order | Clearing paint, layout, filters, or zoom limits on a layer created by one-map-react preserves its drawing position among SDK layers. Changing placement moves the layer to the requested position. | [RNMapbox layer updates](../tests/peers/rnmapbox-layer-order.test.ts), [MapLibre React Native layer updates](../tests/peers/maplibre-layer-order.test.ts) |

On iOS, MapLibre React Native clears ordinary paint and layout fields on the existing SDK layer. Removing a transition requires rebuilding the layer at the same position. If a one-map-react layer uses an existing basemap layer ID, the rebuild preserves its source and source-layer but can discard styling supplied only by the basemap. See the [layer reset regression](../tests/peers/fixtures/maplibre-layer-order.mm).

These rows are source, compiled-method, and package checks. Native linking, renderer behavior, and service acceptance on these versions remain open under [testing](testing.md).

## Renderer acceptance

Mocked tests and package checks cover the adapter mappings. Seeing the map render still requires a browser or a device. [Testing](testing.md) says when to run that.
