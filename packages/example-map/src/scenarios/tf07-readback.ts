/** Pixel used to observe asynchronous native annotation refreshes. */
export const annotationPixel =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYPj/HwADAgH/5ncLrgAAAABJRU5ErkJggg==";

/**
 * Displays and posts the same serialized readback to the native fixture runner.
 *
 * @param payload - Observations collected from the renderer.
 * @param display - Updates the on-screen receipt.
 * @returns The runner response.
 */
export const publishTf07Readback = <Observation extends object>(
  payload: Observation,
  display: (body: string) => void
): Promise<Response> => {
  const body = JSON.stringify(payload);
  display(body);
  return fetch("http://127.0.0.1:8797/tf07", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
};
