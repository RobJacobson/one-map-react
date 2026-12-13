import { useCallback, useRef } from "react";
import type { ReactElement } from "react";
import { Platform, View } from "react-native";

import type { NativeSceneComponents } from "./scene-components.js";
import { Tf09Scene } from "./Tf09Scene.js";
import type { Tf09Probe } from "./Tf09Scene.js";
import { useRunnerCommands } from "./use-runner-commands.js";

/**
 * Runs native TF09 commands against the mounted acceptance scene.
 *
 * @param props - Map components and the optional scene override.
 * @returns The TF09 acceptance viewport.
 */
export const NativeTf09Screen = ({
  components,
  scene: Scene = Tf09Scene,
}: {
  readonly components: NativeSceneComponents;
  readonly scene?: typeof Tf09Scene;
}): ReactElement => {
  const { backend } = components;
  const probe = useRef<Tf09Probe | null>(null);
  const attach = useCallback((value: Tf09Probe | null) => {
    probe.current = value;
  }, []);
  const environment = `${backend.replace("-native", "")}-${Platform.OS}`;
  useRunnerCommands(environment, 400, async ({ id, action, value }) => {
    const scene = probe.current;
    if (!scene) {
      return undefined;
    }

    try {
      const result = await scene.command(action, value);
      return JSON.stringify({ id, result });
    } catch (error) {
      return JSON.stringify({ id, error: commandErrorMessage(error) });
    }
  });

  return (
    <View style={{ flex: 1 }}>
      <Scene
        components={components}
        backend={backend}
        attach={attach}
        style={{ flex: 1 }}
      />
    </View>
  );
};

const commandErrorMessage = (failure: unknown): string => {
  try {
    return String(failure);
  } catch {
    return "Operation failed.";
  }
};
