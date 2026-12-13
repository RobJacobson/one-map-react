import { act, render } from "@testing-library/react";
import { forwardRef, useImperativeHandle } from "react";
import { expect, test, vi } from "vite-plus/test";

import { Tf09Scene } from "../../../packages/example-map/src/scenarios/Tf09Scene.js";
import type { Tf09Probe } from "../../../packages/example-map/src/scenarios/Tf09Scene.js";
import type { NativeMapInputs } from "../src/contracts/index.js";
import type { MapRef } from "../src/index.js";
import { mockMapRef } from "./map-ref-fixture.js";
import { createNativeSceneFixture } from "./native-scene-fixture.js";

const wrapper = vi.fn((_props: NativeMapInputs) => {});
const Camera = forwardRef<MapRef, NativeMapInputs>((props, ref) => {
  useImperativeHandle(ref, () =>
    mockMapRef({
      getCenter: async () => [0, 0],
      getZoom: async () => 2,
    })
  );
  wrapper(props);
  return <>{props.children}</>;
});
Camera.displayName = "Camera";
const components = createNativeSceneFixture(Camera);

const target = { longitude: 0, latitude: 0, zoom: 2, bearing: 0, pitch: 0 };

test("native camera probe reports observed movement independently of an unchanged target", async () => {
  let attached: Tf09Probe | null = null;
  const probe = (): Tf09Probe => {
    if (!attached) {
      throw new Error("Probe not attached");
    }
    return attached;
  };
  const view = render(
    <Tf09Scene
      components={components}
      backend="mapbox-native"
      style={{ width: 400, height: 400 }}
      attach={(value) => {
        attached = value;
      }}
    />
  );
  await act(async () => {
    await probe().command("controlled-camera", {
      enabled: true,
      accept: false,
    });
  });
  const callbacks = wrapper.mock.calls.at(-1)?.[0];
  const proposal = { ...target, longitude: 0.25 };
  act(() => {
    callbacks?.onMove?.({ viewState: proposal, origin: "user" });
    callbacks?.onMoveEnd?.({ viewState: proposal, origin: "user" });
  });
  expect(await probe().command("camera-read")).toMatchObject({
    lastUserViewState: proposal,
    lastUserProposal: proposal,
  });
  await act(async () => {
    await probe().command("controlled-camera", {
      enabled: true,
      accept: false,
    });
  });
  const reset = await probe().command("camera-read");
  expect(
    reset && typeof reset === "object" && "lastUserProposal" in reset
      ? reset.lastUserProposal
      : undefined
  ).toBeUndefined();
  view.unmount();
});
