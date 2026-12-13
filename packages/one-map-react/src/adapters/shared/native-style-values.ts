type NativeStyleSnapshot =
  | string
  | number
  | boolean
  | bigint
  | symbol
  | null
  | undefined
  | CallableFunction
  | ReadonlyArray<NativeStyleSnapshot>
  | { [key: string]: NativeStyleSnapshot };

/**
 * Copies arrays and objects, dropping object fields whose values are undefined.
 *
 * @param value - Expression, style object, or other field forwarded to the wrapper.
 * @returns A snapshot with undefined object fields removed.
 */
export const omitUndefinedFields = (value: unknown): NativeStyleSnapshot =>
  snapshotNativeStyleValue(value, true);

/**
 * Copies the arrays and enumerable string-keyed fields the style bridge reads.
 * A getter cannot change the forwarded value after validation.
 *
 * @param value - Expression, style object, or other field forwarded to the wrapper.
 * @param skipUndefinedFields - Drop undefined object fields for managed inputs.
 * @returns A copied array or record, or the original value for a non-container.
 */
export const snapshotNativeStyleValue = (
  value: unknown,
  skipUndefinedFields = false
): NativeStyleSnapshot => {
  if (Array.isArray(value)) {
    const copy: Array<NativeStyleSnapshot> = [];
    for (const member of value) {
      copy.push(snapshotNativeStyleValue(member, skipUndefinedFields));
    }
    return copy;
  }
  if (
    value === undefined ||
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "symbol" ||
    typeof value === "bigint" ||
    typeof value === "function"
  ) {
    return value;
  }

  const entries: Array<[string, NativeStyleSnapshot]> = [];
  for (const [key, member] of Object.entries(value)) {
    if (skipUndefinedFields && member === undefined) {
      continue;
    }
    entries.push([key, snapshotNativeStyleValue(member, skipUndefinedFields)]);
  }
  return Object.fromEntries(entries);
};
