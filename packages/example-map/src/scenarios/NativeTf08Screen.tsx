import type { GeolocationPosition } from "one-map-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import {
  AppState,
  Dimensions,
  PixelRatio,
  Platform,
  SafeAreaView,
  Text,
  View,
} from "react-native";

import { NativeLocationButton } from "./NativeLocationButton.js";
import type { NativeSceneComponents } from "./scene-components.js";
import { Tf08AcceptanceScene } from "./Tf08AcceptanceScene.js";
import type { Tf08AcceptanceProbe } from "./Tf08AcceptanceScene.js";
import { useRunnerCommands } from "./use-runner-commands.js";
import type {
  RunnerCommand,
  RunnerCommandValue,
  RunnerResult,
} from "./use-runner-commands.js";

/** Explicit application test commands; no portable offline service is exposed. */
export interface Tf08OfflineCommands {
  /** Performs an explicitly requested test action with raw selected SDK output. */
  readonly command: (
    action: string,
    value?: RunnerCommandValue
  ) => Promise<RunnerResult>;
  /** Releases only this screen's observer, including pending setup. */
  readonly dispose: () => void;
}

/**
 * Runs native TF08 application commands for the acceptance runner.
 *
 * @param props - Map components, application services, and initial scene setup.
 * @returns The TF08 map viewport and runner status.
 */
export const NativeTf08Screen = ({
  components,
  getLocationDiagnostic,
  requestLocationPermission,
  getCurrentPosition,
  setNetworkConnected,
  offlineOperations,
  createOfflineCommands,
  createSnapshot,
  startDetached = false,
  nativePuck,
}: {
  readonly components: NativeSceneComponents;
  readonly requestLocationPermission: (
    signal?: AbortSignal
  ) => Promise<RunnerResult>;
  readonly getCurrentPosition: (
    signal?: AbortSignal,
    timeoutMs?: number
  ) => Promise<GeolocationPosition>;
  readonly getLocationDiagnostic?: () => Promise<RunnerResult>;
  readonly setNetworkConnected?: (connected: boolean) => Promise<boolean>;
  readonly offlineOperations?: Readonly<
    Record<
      string,
      (value: RunnerCommandValue) => RunnerResult | Promise<RunnerResult>
    >
  >;
  readonly createOfflineCommands?: () => Tf08OfflineCommands;
  readonly createSnapshot?: (
    value: RunnerCommandValue
  ) => Promise<{ uri: string }>;
  readonly startDetached?: boolean;
  readonly nativePuck?: ReactNode;
}): ReactElement => {
  const { backend } = components;
  const offlineCommands = useRef<Tf08OfflineCommands | undefined>(undefined);
  useEffect(() => {
    const commands = createOfflineCommands?.();
    offlineCommands.current = commands;
    return () => {
      offlineCommands.current = undefined;
      commands?.dispose();
    };
  }, [createOfflineCommands]);

  const [sceneMounted, setSceneMounted] = useState(!startDetached);
  const mapHost = useRef<View>(null);
  const probe = useRef<Tf08AcceptanceProbe | null>(null);
  const [status, setStatus] = useState("TF08 awaiting runner");
  const attach = useCallback((value: Tf08AcceptanceProbe | null) => {
    probe.current = value;
  }, []);
  const readDevice = async () => {
    const host = mapHost.current;
    if (!host) {
      throw new Error("Acceptance viewport is not mounted.");
    }
    const mapFrame = await new Promise<{
      x: number;
      y: number;
      width: number;
      height: number;
    }>((resolve) => {
      host.measureInWindow((x, y, width, height) =>
        resolve({ x, y, width, height })
      );
    });
    return {
      scale: PixelRatio.get(),
      window: Dimensions.get("window"),
      mapFrame,
    };
  };

  const runAction = ({
    action,
    value,
  }: RunnerCommand): RunnerResult | Promise<RunnerResult> => {
    const scene = probe.current;
    switch (action) {
      case "device-info":
        return readDevice();
      case "named-offline":
        return runOfflineOperation(
          offlineOperations,
          String(value?.operation),
          value ?? {}
        );
      case "network":
        return setNetworkConnected
          ? setNetworkConnected(value?.connected === true)
          : scene?.command(action, value);
      case "configure":
        if (!scene) {
          setSceneMounted(true);
          return null;
        }
        return scene.command(action, value);
      default:
        if (action.startsWith("offline-")) {
          return offlineCommands.current
            ? offlineCommands.current.command(action, value)
            : scene?.command(action, value);
        }
        if (!scene) {
          throw new Error("Acceptance map has not mounted.");
        }
        return action === "snapshot" && createSnapshot
          ? createSnapshot(value ?? {})
          : scene.command(action, value);
    }
  };

  const execute = async (request: RunnerCommand): Promise<string> => {
    const { id, environment, action } = request;
    setStatus(`TF08 ${action}`);
    try {
      const value = await runAction(request);
      return JSON.stringify({ id, environment, ok: true, value });
    } catch (error) {
      const failure = {
        id,
        environment,
        ok: false,
        ...describeCommandError(error),
      };
      if (action !== "position") {
        return JSON.stringify(failure);
      }

      const appState = AppState.currentState;
      try {
        const nativeCachedPosition = await getLocationDiagnostic?.();
        return JSON.stringify({
          ...failure,
          diagnostic: { appState, nativeCachedPosition },
        });
      } catch {
        return JSON.stringify({ ...failure, diagnostic: { appState } });
      }
    }
  };

  const environment = `${backend.replace("-native", "")}-${Platform.OS}`;
  useRunnerCommands(environment, 200, execute, () =>
    setStatus("TF08 awaiting runner transport")
  );

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <Text testID="tf08-status">{status}</Text>
      <View ref={mapHost} collapsable={false} style={{ flex: 1 }}>
        {sceneMounted && (
          <Tf08AcceptanceScene
            components={components}
            renderLocation={NativeLocationButton}
            renderCoveragePopup={(children) =>
              renderCoveragePopup(components.Marker, children)
            }
            backend={backend}
            requestLocationPermission={requestLocationPermission}
            getCurrentPosition={getCurrentPosition}
            style={{ flex: 1 }}
            attach={attach}
            fixtureUrl="http://127.0.0.1:8798"
            nativePuck={nativePuck}
            overlay={
              <View
                style={{ width: 40, height: 40, backgroundColor: "#00ff00" }}
              />
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
};

/** Redacts credentials before sending an action error to the runner. */
const describeCommandError = (error: unknown) => {
  if (error instanceof Error) {
    const { name, message } = error;
    if (typeof name === "string" && typeof message === "string") {
      return {
        error: name,
        message: message
          .replaceAll(/\b(?:pk|sk)\.[A-Za-z0-9._-]+/g, "[redacted]")
          .replaceAll(
            /([?&](?:access_token|sku|key)=)[^&\s]+/gi,
            "$1[redacted]"
          )
          .slice(0, 500),
      };
    }
  }
  return { error: "OperationError", message: "Operation failed." };
};

interface OfflineOperationReceipt {
  readonly value: RunnerResult;
  readonly warnings: Array<string>;
}

const runOfflineOperation = async (
  operations:
    | Readonly<
        Record<
          string,
          (value: RunnerCommandValue) => RunnerResult | Promise<RunnerResult>
        >
      >
    | undefined,
  operation: string,
  input: RunnerCommandValue
): Promise<OfflineOperationReceipt> => {
  if (!operations || !Object.hasOwn(operations, operation)) {
    throw new Error("Unknown named offline operation.");
  }
  const warnings: Array<string> = [];
  // oxlint-disable-next-line eslint/no-console -- Capture and restore the native warning probe.
  const warn = console.warn;
  // oxlint-disable-next-line eslint/no-console -- Capture and restore the native warning probe.
  console.warn = (...values: Array<unknown>) =>
    warnings.push(values.map(String).join(" "));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const value = await Promise.race([
      Promise.resolve().then(() => operations[operation](input)),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error("Named offline operation timed out.")),
          10_000
        );
      }),
    ]);
    return { value: value ?? null, warnings };
  } finally {
    clearTimeout(timer);
    // oxlint-disable-next-line eslint/no-console -- Capture and restore the native warning probe.
    console.warn = warn;
  }
};

const renderCoveragePopup = (
  Marker: NativeSceneComponents["Marker"],
  children: ReactNode
): ReactNode => (
  <Marker longitude={-122.35} latitude={47.61} anchor="bottom">
    <View
      style={{
        padding: 12,
        backgroundColor: "white",
        borderRadius: 6,
        maxWidth: 240,
      }}
    >
      {children}
    </View>
  </Marker>
);
