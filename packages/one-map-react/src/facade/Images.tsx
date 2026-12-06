import type { ReactElement } from "react";

import type { ImagesProps } from "../contracts/index.js";
import { useMapSession } from "./MapSessionContext.js";

/**
 * Registers style images through the enclosing native map.
 *
 * Registration waits for style readiness,
 * entries update independently and successful registrations are removed on
 * unmount. Registration follows the selected native wrapper's behavior.
 *
 * @param props - Image entries keyed by style image name.
 * @returns The selected native Images adapter element.
 * @throws When rendered outside a native Map.
 */
export const Images = (props: ImagesProps): ReactElement => {
  const { Images: NativeImages } = useMapSession("Images").components;
  return <NativeImages {...props} />;
};
