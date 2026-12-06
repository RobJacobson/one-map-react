import { Images as MaplibreImages } from "@maplibre/maplibre-react-native";
import type { ReactElement } from "react";

import type { ImagesProps, UrlImage } from "../../contracts/index.js";
import { renderNativeImageEntries } from "../shared/index.js";

const renderMaplibreImage = (name: string, entry: UrlImage): ReactElement => (
  <MaplibreImages
    images={{
      [name]: { source: { uri: entry.url }, sdf: entry.sdf },
    }}
  />
);

/**
 * Registers each image through a separate MapLibre Native wrapper owner.
 *
 * @param props - Named style image entries.
 * @returns Independent registration elements for the current entries.
 */
export const MaplibreNativeImages = ({ images }: ImagesProps): ReactElement =>
  renderNativeImageEntries(images, renderMaplibreImage);
