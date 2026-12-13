import type { MapView } from "@rnmapbox/maps";
import { useEffect, useState } from "react";
import type { ComponentProps } from "react";
import { Platform } from "react-native";

/**
 * Keeps the RNMapbox iOS scale hide/restore commits separated by a frame.
 *
 * @param scaleBarPosition - The position passed to RNMapbox.
 * @param width - Measured map host width.
 * @param height - Measured map host height.
 * @param enabled - The requested scale visibility or the SDK default.
 * @returns Whether to hide the scale on this commit to trigger a native refresh.
 */
export const useMapboxScalePosition = (
  scaleBarPosition: ComponentProps<typeof MapView>["scaleBarPosition"],
  width: number | undefined,
  height: number | undefined,
  enabled: boolean | undefined
): boolean => {
  const isIos = Platform.OS === "ios";
  const hasScalePosition = isIos && scaleBarPosition !== undefined;
  const [hasConfiguredScalePosition, setHasConfiguredScalePosition] =
    useState(hasScalePosition);
  // RNMapbox iOS retains custom margins when the position prop is removed.
  if (hasScalePosition && !hasConfiguredScalePosition) {
    setHasConfiguredScalePosition(true);
  }

  const scalePositionKey =
    isIos && (hasScalePosition || hasConfiguredScalePosition)
      ? JSON.stringify([scaleBarPosition, width, height])
      : "";
  const [appliedScalePosition, setAppliedScalePosition] =
    useState(scalePositionKey);
  // RNMapbox iOS stores position updates without marking its scale dirty.
  // Native layout can reset the scale. Separate its hide/restore commits by a
  // frame so Fabric cannot merge away the enabled setter's dirty notification.
  const refreshScalePosition =
    isIos && appliedScalePosition !== scalePositionKey && enabled !== false;
  useEffect(() => {
    if (!isIos) {
      return;
    }
    if (!refreshScalePosition) {
      // eslint-disable-next-line react/set-state-in-effect -- Keep the RNMapbox iOS scale hide/restore commits separate; synchronizing this key preserves the native dirty notification.
      setAppliedScalePosition(scalePositionKey);
      return;
    }
    const frame = requestAnimationFrame(() =>
      setAppliedScalePosition(scalePositionKey)
    );
    return () => cancelAnimationFrame(frame);
  }, [isIos, scalePositionKey, refreshScalePosition]);

  return refreshScalePosition;
};
