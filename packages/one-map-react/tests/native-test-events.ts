/**
 * Reads a callback from a mocked native host instance.
 *
 * @param value - Prop read back from the test renderer.
 * @returns The callback for the synthetic event fixture.
 * @throws When the adapter failed to supply a handler.
 */
export const readNativeTestCallback = <Args extends Array<unknown>>(
  value: unknown
): ((...args: Args) => void) => {
  if (typeof value !== "function") {
    throw new Error("Expected the native host to receive a callback.");
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The fixture passes the event payload for this host prop.
  return value as (...args: Args) => void;
};
