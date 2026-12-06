import { Images as RnmapboxImages } from "@rnmapbox/maps";
import type { ReactElement } from "react";

import type { ImagesProps, UrlImage } from "../../contracts/index.js";
import { renderNativeImageEntries } from "../shared/index.js";

const renderRnmapboxImage = (name: string, entry: UrlImage): ReactElement => (
  <RnmapboxImages images={{ [name]: entry }} />
);

/**
 * Registers each image through a separate RNMapbox wrapper owner.
 *
 * @param props - Named style image entries.
 * @returns Independent registration elements for the current entries.
 */
export const MapboxNativeImages = ({ images }: ImagesProps): ReactElement =>
  renderNativeImageEntries(images, renderRnmapboxImage);
