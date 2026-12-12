import { useCallback, useLayoutEffect, useRef, useState } from "react";

type CallbackArgs = Record<string, Array<unknown>>;

type OptionalCallbacks<Args extends CallbackArgs> = {
  readonly [Key in keyof Args]: ((...args: Args[Key]) => void) | undefined;
};

type ActiveCallbacks<Args extends CallbackArgs> = {
  readonly [Key in keyof Args]-?: (...args: Args[Key]) => void;
};

/**
 * Shares one committed callback snapshot and lifetime across a fixed set of names.
 *
 * @param callbacks - Fixed callback names; their optional functions may change.
 * @returns Stable handlers with each callback's argument types and teardown guard.
 */
export const useActiveCallbacks = <Args extends CallbackArgs>(
  callbacks: OptionalCallbacks<Args>
): ActiveCallbacks<Args> => {
  const dispatch = useActiveCallback(
    (key: keyof Args, args: Args[keyof Args]) => {
      callbacks[key]?.(...args);
    }
  );
  const [handlers] = useState(() => {
    const installed: Partial<ActiveCallbacks<Args>> = {};
    const install = <Key extends keyof Args>(key: Key): void => {
      Object.defineProperty(installed, key, {
        value: (...args: Args[Key]) => dispatch(key, args),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    };
    for (const key in callbacks) {
      if (Object.hasOwn(callbacks, key)) {
        install(key);
      }
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Every own callback key above receives its corresponding handler tuple.
    return installed as ActiveCallbacks<Args>;
  });

  return handlers;
};

/**
 * Returns a function that calls `callback` only while the component is mounted.
 *
 * The live callback is stored during commit so an uncommitted render, including
 * a suspended transition, cannot replace the handler on a still-visible map.
 * Mount and unmount update the guard in a layout effect, so a parent layout
 * effect in the same unmount commit cannot call the handler after the map is
 * removed.
 *
 * @param callback - Latest user callback, which may be omitted.
 * @returns A stable function that reads the committed callback and ignores calls after unmount.
 */
export const useActiveCallback = <Args extends Array<unknown>>(
  callback: ((...args: Args) => void) | undefined
): ((...args: Args) => void) => {
  const callbackRef = useRef(callback);
  const active = useRef(true);

  useLayoutEffect(() => {
    callbackRef.current = callback;
  });

  useLayoutEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  return useCallback((...args: Args) => {
    if (active.current) {
      callbackRef.current?.(...args);
    }
  }, []);
};
