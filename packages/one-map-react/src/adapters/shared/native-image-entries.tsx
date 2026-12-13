import { Fragment } from "react";
import type { ReactElement } from "react";

import type {
  ImageEntry,
  ImagesProps,
  UrlImage,
} from "../../contracts/index.js";

type ImageRender = (name: string, entry: UrlImage) => ReactElement;
/**
 * Renders one independent registration owner per image entry.
 *
 * @param images - Style image entries keyed by name.
 * @param render - Builds the wrapper registration for one named entry.
 * @returns Fragment of keyed registration elements.
 */
export const renderNativeImageEntries = (
  images: ImagesProps["images"],
  render: ImageRender
): ReactElement => {
  const toEntry = ([name, value]: [string, ImageEntry]): ReactElement => {
    const image = typeof value === "string" ? { url: value } : value;
    return (
      <Fragment key={JSON.stringify([name, image.url, image.sdf ?? false])}>
        {render(name, image)}
      </Fragment>
    );
  };
  return <>{Object.entries(images).map(toEntry)}</>;
};
