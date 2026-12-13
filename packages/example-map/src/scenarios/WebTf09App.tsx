import { useCallback, useState, useRef } from "react";
import type { ComponentType, ReactNode } from "react";

import type { WebBackend, WebSceneComponents } from "./scene-components.js";
import { Tf09Scene } from "./Tf09Scene.js";
import type { Tf09Probe } from "./Tf09Scene.js";
import type { RunnerResult } from "./use-runner-commands.js";
import { WebTf09Media } from "./WebTf09Media.js";
import type { Tf09Media } from "./WebTf09Media.js";

declare global {
  interface Window {
    /** Targeted advanced rendering acceptance actions. */
    __oneMapTf09?: Tf09Probe;
  }
}

/** Browser entry selected by ?tf09=rendering. */
export const WebTf09App = ({
  components,
  backend,
  renderMedia,
  renderProbe: RenderingProbe,
}: {
  readonly components: WebSceneComponents;
  readonly backend: WebBackend;
  readonly renderMedia: (media: Tf09Media) => ReactNode;
  readonly renderProbe: ComponentType<{
    readonly attachNamed: (read: (() => RunnerResult) | undefined) => void;
  }>;
}) => {
  const namedRef = useRef<(() => RunnerResult) | undefined>(undefined);
  const attachNamed = useCallback((read: (() => RunnerResult) | undefined) => {
    namedRef.current = read;
  }, []);
  const readNamed = useCallback(() => {
    if (!namedRef.current) {
      throw new Error("The rendering probe is detached.");
    }
    return namedRef.current();
  }, []);
  const [media, setMedia] = useState(false);
  const [moved, setMoved] = useState(false);
  const attach = useCallback((probe: Tf09Probe | null) => {
    if (probe) {
      window.__oneMapTf09 = {
        command: async (action, value) => {
          if (action === "media") {
            setMedia(value?.enabled === true);
            setMoved(value?.moved === true);
            return true;
          }
          return probe.command(action, value);
        },
      };
    } else {
      delete window.__oneMapTf09;
    }
  }, []);
  return (
    <Tf09Scene
      backend={backend}
      components={components}
      attach={attach}
      named={readNamed}
      style={{ width: "100vw", height: "100vh" }}
    >
      <RenderingProbe attachNamed={attachNamed} />
      <WebTf09Media enabled={media} moved={moved} render={renderMedia} />
    </Tf09Scene>
  );
};
