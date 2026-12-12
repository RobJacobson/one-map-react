import { useState } from "react";

import { isRecord } from "../adapters/shared/index.js";

/**
 * Throws when a creation option of an owned resource changes between renders.
 *
 * Sources and layers own renderer resources whose creation inputs cannot be
 * updated in place on every adapter. The first render's values win for the
 * component's lifetime; a later change fails instead of silently applying on
 * one backend and being ignored on another.
 *
 * @param owner - Description of the owned resource, such as `Source "routes"`.
 * @param options - Creation options captured for this render.
 * @throws When an option value differs from the first render.
 */
export const useStableOptions = <Options extends object>(
  owner: string,
  options: Options
): void => {
  const [initial] = useState(() => options);

  const changed = changedOptionKey(initial, options);

  if (changed !== undefined) {
    throw new Error(
      `${owner} changed the creation option "${changed}". ` +
        "Remount it with a new React key to recreate the resource."
    );
  }
};

/**
 * Returns the first key whose value differs between two option objects, or
 * `undefined` when they match. Arrays and plain records compare by value;
 * class instances retain identity.
 *
 * @param previous - Options captured on the first render.
 * @param next - Options from the current render.
 * @returns The first changed key, or `undefined`.
 */
export const changedOptionKey = <Previous extends object, Next extends object>(
  previous: Previous,
  next: Next
): string | undefined => {
  if (!isRecord(previous) || !isRecord(next)) {
    return undefined;
  }
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);

  for (const key of keys) {
    if (!optionValueEquals(previous[key], next[key])) {
      return key;
    }
  }

  return undefined;
};

const optionValueEquals = (left: unknown, right: unknown): boolean => {
  if (Object.is(left, right)) {
    return true;
  }

  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((value, index) => optionValueEquals(value, right[index]))
    );
  }

  if (isPlainRecord(left) && isPlainRecord(right)) {
    return changedOptionKey(left, right) === undefined;
  }

  return false;
};

const isPlainRecord = (value: unknown): value is object => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};
