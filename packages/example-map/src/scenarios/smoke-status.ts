/**
 * Polls a pending observation sequentially until it succeeds.
 *
 * @param read - Reports whether the observed condition has been met.
 * @param label - Observation named in timeout errors.
 * @param signal - Cancellation signal for the owning phase.
 * @param timeout - Maximum pending time in milliseconds.
 * @returns Resolves when the condition is met.
 * @throws When the observation fails, times out, or is cancelled.
 */
export const observe = async (
  read: () => Promise<boolean>,
  label: string,
  signal: AbortSignal,
  timeout = 5000
): Promise<void> => {
  const deadline = Date.now() + timeout;
  while (true) {
    assertActive(signal);
    const done = await read();
    assertActive(signal);
    if (done) {
      return;
    }
    if (Date.now() >= deadline) {
      throw new Error(`${label} timed out after ${timeout} ms.`);
    }
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(new Error("Smoke phase cancelled."));
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", abort);
        resolve();
      }, 100);
      signal.addEventListener("abort", abort, { once: true });
    });
  }
};

/**
 * Guards observations after their phase ends.
 *
 * @param signal - Cancellation signal for the owning phase.
 * @throws When the signal has been aborted.
 */
export const assertActive = (signal: AbortSignal): void => {
  if (signal.aborted) {
    throw new Error("Smoke phase cancelled.");
  }
};

/**
 * Publishes a status line to the screen, log, and optional native runner.
 *
 * @param next - Formatted scenario status.
 * @param setStatus - Updates the visible status.
 * @param statusUrl - Optional endpoint for the native runner.
 */
export const publishStatus = (
  next: string,
  setStatus: (status: string) => void,
  statusUrl?: string
): void => {
  // oxlint-disable-next-line eslint/no-console -- Preserve the acceptance scenario’s console output.
  console.log(next);
  setStatus(next);
  if (statusUrl) {
    void fetch(statusUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: next,
    }).catch(() => undefined);
  }
};

/**
 * Formats a map error for the single-line query and source status receipts.
 *
 * @param error - Failure delivered by the renderer.
 * @returns A whitespace-free message of at most 80 characters.
 */
export const errorText = (error: unknown): string => {
  const text =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "map-error";

  return text.replaceAll(/\s+/g, "-").slice(0, 80);
};
