import type { ReactNode } from "react";

interface CameraDispatch {
  readonly sequence: number;
  readonly phase: "dispatch" | "acknowledged" | "rejected";
  readonly id: number;
  readonly center: unknown;
  readonly pending: ReadonlyArray<number>;
}

/** Test-only SDK camera observations; the installed package remains unchanged. */
export const cameraDispatchObservation = {
  events: [] as Array<CameraDispatch>,
  pending: new Set<number>(),
  nextId: 0,
};

interface CameraOptions {
  readonly centerCoordinate?: unknown;
  readonly center?: unknown;
}

interface CameraRenderProps {
  readonly ref?: unknown;
}

type ObservedRef = <Handle extends object>(instance: Handle | null) => void;
type CameraRender = (props: CameraRenderProps, ref: ObservedRef) => ReactNode;

type CameraDispatchMethod<Handle> = (
  this: Handle,
  options: CameraOptions
) => void | PromiseLike<void>;

/**
 * Observes the real wrapper camera ref without changing its arguments or return value.
 * @param camera - Selected wrapper's memo or forwardRef Camera component.
 * @param method - The wrapper method used by the frozen adapter's jumpTo.
 * @returns Cleanup that restores the selected wrapper and retires late observations.
 */
export const observeCameraDispatch = <Camera extends object>(
  camera: Camera,
  method: string
): (() => void) => {
  let active = true;
  const implementation = ("type" in camera ? camera.type : undefined) ?? camera;
  const observeRef =
    (ref: unknown) =>
    <Handle extends object>(instance: Handle | null): void => {
      const observed =
        instance &&
        new Proxy(instance, {
          get: (target, key) => {
            // oxlint-disable-next-line quality/no-reflect-get -- Forward arbitrary SDK members with the original target as receiver.
            const value: unknown = Reflect.get(target, key);
            if (key !== method || typeof value !== "function") {
              return value;
            }
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The selected SDK exposes this named camera command on its ref.
            const dispatch = value as CameraDispatchMethod<Handle>;
            return (options: CameraOptions) => {
              if (!active) {
                return dispatch.call(target, options);
              }
              const state = cameraDispatchObservation;
              const id = ++state.nextId;
              const center = options.centerCoordinate ?? options.center;
              const record = (phase: CameraDispatch["phase"]): void => {
                if (!active) {
                  return;
                }
                state.events.push({
                  sequence: state.events.length + 1,
                  phase,
                  id,
                  center,
                  pending: [...state.pending],
                });
              };
              record("dispatch");
              state.pending.add(id);
              try {
                const result = dispatch.call(target, options);
                void Promise.resolve(result).then(
                  () => {
                    record("acknowledged");
                    state.pending.delete(id);
                  },
                  () => {
                    record("rejected");
                    state.pending.delete(id);
                  }
                );
                return result;
              } catch (error) {
                record("rejected");
                state.pending.delete(id);
                throw error;
              }
            };
          },
        });
      if (typeof ref === "function") {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React also supplies callback refs to this interception point.
        const attach = ref as (value: Handle | null) => void;
        attach(observed);
      } else if (ref && typeof ref === "object") {
        Reflect.set(ref, "current", observed);
      }
    };
  if (
    typeof implementation === "function" &&
    "type" in camera &&
    camera.type === implementation
  ) {
    // MapLibre accepts the ref as a React 19 prop; RNMapbox uses forwardRef.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Memo.type is the selected React 19 component.
    const render = implementation as (props: CameraRenderProps) => ReactNode;
    Reflect.set(camera, "type", (props: CameraRenderProps) =>
      render({ ...props, ref: observeRef(props.ref) })
    );
    return () => {
      if (!active) {
        return;
      }
      active = false;
      Reflect.set(camera, "type", implementation);
    };
  }
  const original =
    implementation &&
    typeof implementation === "object" &&
    "render" in implementation
      ? implementation.render
      : undefined;
  if (typeof original !== "function") {
    throw new Error(
      "Expected the selected wrapper's memo or forwardRef Camera."
    );
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React forwardRef supplies this render function with a separate ref.
  const render = original as CameraRender;
  Reflect.set(
    implementation,
    "render",
    (props: CameraRenderProps, ref: unknown) => render(props, observeRef(ref))
  );
  return () => {
    if (!active) {
      return;
    }
    active = false;
    Reflect.set(implementation, "render", original);
  };
};

/**
 * Installs observations only for the selected advanced native scenario.
 * @param scenario - Scenario about to mount.
 * @param backend - Its selected backend.
 * @param cameras - The actual installed wrapper camera components.
 * @returns Cleanup to call before replacing the scenario.
 */
export const observeAcceptanceCamera = <Camera extends object>(
  scenario: string,
  backend: "mapbox" | "maplibre",
  cameras: Readonly<Partial<Record<"mapbox" | "maplibre", Camera>>>
): (() => void) => {
  if (scenario !== "tf09") {
    return () => {};
  }
  const camera = cameras[backend];
  if (!camera) {
    throw new Error("Selected acceptance camera is not attached.");
  }
  cameraDispatchObservation.events = [];
  cameraDispatchObservation.pending.clear();
  return observeCameraDispatch(
    camera,
    backend === "mapbox" ? "setCamera" : "jumpTo"
  );
};
