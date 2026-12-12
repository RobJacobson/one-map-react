import { act, cleanup, render } from "@testing-library/react";
import { useEffect } from "react";
import type { ReactNode } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test";

import { createNativeSceneComponents } from "../src/scenarios/native-scene-components.js";
import { NativeTf08Screen } from "../src/scenarios/NativeTf08Screen.js";
import { NativeTf09Screen } from "../src/scenarios/NativeTf09Screen.js";
import type { NativeSceneComponents } from "../src/scenarios/scene-components.js";
import type { Tf09Probe } from "../src/scenarios/Tf09Scene.js";

const noop = (): void => {};

vi.mock("../src/scenarios/Tf08AcceptanceScene.js", async () => {
  const react = await import("react");
  return {
    Tf08AcceptanceScene: () =>
      react.createElement("div", { "data-testid": "tf08-scene" }),
  };
});
vi.mock("../src/scenarios/Tf09Scene.js", () => ({
  Tf09Scene: () => null,
}));
vi.mock("react-native", async () => {
  const react = await import("react");
  const View = ({ children }: { children?: ReactNode }) =>
    react.createElement("div", {}, children);
  return { View, SafeAreaView: View, Text: View, Platform: { OS: "android" } };
});

const components = createNativeSceneComponents("mapbox-native", {
  Map: () => null,
  Marker: () => null,
  Source: () => <></>,
  Layer: () => <></>,
  MapProvider: () => <></>,
  useMap: () => ({}),
});

const operation = vi.fn<() => Promise<string | object | undefined>>();
const command = { id: "request-1", environment: "mapbox-android" };
const tf09Request = { ...command, action: "replace-style" };

const replacementComponents: NativeSceneComponents = {
  ...components,
  backend: "maplibre-native",
};

const ReadyTf09Scene = ({
  attach,
}: {
  attach: (probe: Tf09Probe | null) => void;
}) => {
  useEffect(() => {
    attach({ command: operation });
    return () => attach(null);
  }, [attach]);
  return <></>;
};

const renderTf08 = (selected = components) => (
  <NativeTf08Screen
    components={selected}
    requestLocationPermission={async () => undefined}
    getCurrentPosition={async () => ({ lngLat: [0, 0] })}
    offlineOperations={{ clear: operation }}
    startDetached
  />
);

const scenarios = [
  {
    name: "TF08",
    intervalMs: 200,
    request: {
      ...command,
      action: "named-offline",
      value: { operation: "clear" },
    },
    success: {
      ...command,
      ok: true,
      value: { value: "completed", warnings: [] },
    },
    failure: {
      ...command,
      ok: false,
      error: "Error",
      message: "Command failed",
    },
    serializationFailure: { ...command, ok: false, error: "TypeError" },
    screen: renderTf08,
  },
  {
    name: "TF09",
    intervalMs: 400,
    request: tf09Request,
    success: { id: command.id, result: "completed" },
    failure: { id: command.id, error: "Error: Command failed" },
    serializationFailure: {
      id: command.id,
      error: expect.stringMatching(/BigInt/i),
    },
    screen: (selected = components) => (
      <NativeTf09Screen components={selected} scene={ReadyTf09Scene} />
    ),
  },
];

beforeEach(() => {
  vi.useFakeTimers();
  operation.mockReset().mockResolvedValue("completed");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe.each(scenarios)(
  "$name native runner",
  ({ intervalMs, request, success, failure, serializationFailure, screen }) => {
    test("retries the same result after a network error and HTTP 500", async () => {
      const post = vi
        .fn<(options: RequestInit) => Promise<Response>>()
        .mockRejectedValueOnce(new Error("Network unavailable"))
        .mockResolvedValueOnce(new Response(null, { status: 500 }))
        .mockResolvedValue(new Response());
      const get = vi.fn(() => request);
      mockRunner(get, post);
      const mounted = render(screen());

      await advancePoll(intervalMs);
      expect(post).toHaveBeenCalledTimes(1);
      mounted.rerender(screen());
      await advancePoll(intervalMs);
      expect(post).toHaveBeenCalledTimes(2);
      await advancePoll(intervalMs);
      expect(post).toHaveBeenCalledTimes(3);
      expect(get).toHaveBeenCalledTimes(1);
      await advancePoll(intervalMs * 2);

      const [first, second, third] = post.mock.calls;
      expect(JSON.parse(String(first?.[0]?.body))).toEqual(success);
      expect(second?.[0]?.body).toBe(first?.[0]?.body);
      expect(third?.[0]?.body).toBe(first?.[0]?.body);
      expect(post).toHaveBeenCalledTimes(3);
      expect(get).toHaveBeenCalledTimes(3);
      expect(operation).toHaveBeenCalledTimes(1);
    });

    test("retries a command error without executing the command again", async () => {
      operation.mockRejectedValue(new Error("Command failed"));
      const post = vi
        .fn<(options: RequestInit) => Promise<Response>>()
        .mockResolvedValueOnce(new Response(null, { status: 500 }))
        .mockResolvedValue(new Response());
      mockRunner(() => request, post);
      render(screen());

      await advancePoll(intervalMs * 3);

      const [first, second] = post.mock.calls;
      expect(JSON.parse(String(first?.[0]?.body))).toEqual(failure);
      expect(second?.[0]?.body).toBe(first?.[0]?.body);
      expect(post).toHaveBeenCalledTimes(2);
      expect(operation).toHaveBeenCalledTimes(1);
    });

    test("reports an unserializable command result as a command error", async () => {
      // @ts-expect-error A malformed runtime result must still produce an error receipt.
      operation.mockResolvedValue(1n);
      const post = mockRunner(() => request);
      render(screen());

      await advancePoll(intervalMs);

      expect(post).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(post.mock.calls[0]?.[0]?.body))).toMatchObject(
        serializationFailure
      );
    });

    test("ignores a command response that arrives after unmount", async () => {
      const { promise, resolve } = deferred<typeof request>();
      const get = vi.fn(() => promise);
      const post = mockRunner(get);
      const mounted = render(screen());

      await advancePoll(intervalMs * 2);
      expect(get).toHaveBeenCalledTimes(1);
      mounted.unmount();
      await act(async () => {
        resolve(request);
      });
      await advancePoll(intervalMs);

      expect(get).toHaveBeenCalledTimes(1);
      expect(operation).not.toHaveBeenCalled();
      expect(post).not.toHaveBeenCalled();
    });

    test("discards a result from an operation that completes after unmount", async () => {
      const { promise, resolve } =
        deferred<Awaited<ReturnType<typeof operation>>>();
      operation.mockReturnValue(promise);
      const get = vi.fn(() => request);
      const post = mockRunner(get);
      const mounted = render(screen());

      await advancePoll(intervalMs * 2);
      expect(get).toHaveBeenCalledTimes(1);
      expect(operation).toHaveBeenCalledTimes(1);
      mounted.unmount();
      await act(async () => {
        resolve("completed");
      });
      await advancePoll(intervalMs);

      expect(post).not.toHaveBeenCalled();
    });

    test("serves the replacement environment while old work settles", async () => {
      const { promise, resolve } =
        deferred<Awaited<ReturnType<typeof operation>>>();
      operation.mockReturnValueOnce(promise);
      const replacement = { ...request, environment: "maplibre-android" };
      const get = vi
        .fn()
        .mockReturnValueOnce(replacement)
        .mockReturnValueOnce(request)
        .mockReturnValue(replacement);
      const post = mockRunner(get);
      const mounted = render(screen());

      await advancePoll(intervalMs);
      expect(operation).not.toHaveBeenCalled();
      await advancePoll(intervalMs);
      expect(operation).toHaveBeenCalledTimes(1);
      mounted.rerender(screen(replacementComponents));
      await advancePoll(intervalMs);
      expect(post).toHaveBeenCalledTimes(1);
      await act(async () => {
        resolve("stale");
      });

      expect(operation).toHaveBeenCalledTimes(2);
      expect(post).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(post.mock.calls[0]?.[0]?.body))).toEqual(
        "environment" in success
          ? { ...success, environment: replacement.environment }
          : success
      );
    });
  }
);

test("TF08 configure mounts the scene and acknowledges without a probe", async () => {
  const post = mockRunner(() => ({ ...command, action: "configure" }));
  const mounted = render(renderTf08());
  expect(mounted.queryByTestId("tf08-scene")).toBeNull();

  await advancePoll(200);

  expect(mounted.queryByTestId("tf08-scene")).not.toBeNull();
  expect(JSON.parse(String(post.mock.calls[0]?.[0]?.body))).toEqual({
    ...command,
    ok: true,
    value: null,
  });
});

test("TF09 handles a deferred command once the scene attaches", async () => {
  const post = mockRunner(() => tf09Request);
  const mounted = render(<NativeTf09Screen components={components} />);

  await advancePoll(800);
  expect(operation).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
  mounted.rerender(
    <NativeTf09Screen components={components} scene={ReadyTf09Scene} />
  );
  await advancePoll(400);

  expect(operation).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledTimes(1);
});

test("TF09 acknowledges a rejection that cannot be converted to a string", async () => {
  operation.mockRejectedValue(Object.create(null));
  const post = mockRunner(() => tf09Request);
  render(<NativeTf09Screen components={components} scene={ReadyTf09Scene} />);

  await advancePoll(800);

  expect(operation).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(post.mock.calls[0]?.[0]?.body))).toEqual({
    id: command.id,
    error: "Operation failed.",
  });
});

test("TF08 acknowledges a wrapper error with a non-string message", async () => {
  operation.mockRejectedValue(Object.assign(new Error(), { message: 42 }));
  const post = mockRunner(() => ({
    ...command,
    action: "named-offline",
    value: { operation: "clear" },
  }));
  render(renderTf08());

  await advancePoll(400);

  expect(operation).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(post.mock.calls[0]?.[0]?.body))).toMatchObject({
    ...command,
    ok: false,
    message: "Operation failed.",
  });
});

const mockRunner = (
  get: () => object | string | null | undefined,
  post = vi
    .fn<(options: RequestInit) => Promise<Response>>()
    .mockResolvedValue(new Response())
) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, options?: RequestInit) => {
      if (
        url === "http://127.0.0.1:8798/result" &&
        options?.method === "POST"
      ) {
        return post(options);
      }
      if (url === "http://127.0.0.1:8798/command") {
        return { ok: true, json: get };
      }
      throw new Error("Unexpected runner request");
    })
  );
  return post;
};

const advancePoll = (intervalMs: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(intervalMs);
  });

const deferred = <T,>() => {
  let resolve: (value: T) => void = noop;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
};
