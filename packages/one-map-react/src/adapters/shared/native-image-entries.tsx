import { Fragment, type ReactElement } from "react";

import type { ImagesProps, UrlImage } from "../../contracts/index.js";

type ImageRender = (name: string, entry: UrlImage) => ReactElement;
type ImageEntryPair = readonly [string, ImagesProps["images"][string]];

const toUrlImage = (value: ImagesProps["images"][string]): UrlImage =>
  // The RNMapbox iOS loader reads a URL dictionary, including for shorthand URLs.
  typeof value === "string" ? { url: value } : value;

const renderImageEntry = (
  [name, value]: ImageEntryPair,
  render: ImageRender
): ReactElement => {
  const image = toUrlImage(value);
  return (
    <Fragment key={JSON.stringify([name, image.url, image.sdf ?? false])}>
      {render(name, image)}
    </Fragment>
  );
};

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
  const toEntry = (entry: ImageEntryPair): ReactElement =>
    renderImageEntry(entry, render);
  return <>{Object.entries(images).map(toEntry)}</>;
};
