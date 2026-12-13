import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

import { transformSync, types } from "@babel/core";
import { act, render } from "@testing-library/react";
import { Component, createElement } from "react";
import { expect, test, vi } from "vite-plus/test";
const requireDependency = createRequire(resolve("package.json"));
const evaluate = (directory, name, dependency) => {
  const file = directory === "dist" ? name.replace(/\.tsx?$/, ".js") : name;
  const exports = {};
  const source = readFileSync(
    resolve("packages/example-map", directory, file),
    "utf8"
  );
  if (directory === "dist") {
    expect(source).not.toMatch(/\b__require\b|["']node:module["']/);
  }
  const compiled = transformSync(source, {
    filename: file,
    configFile: resolve("babel.config.cjs"),
    plugins: [
      () => ({
        visitor: {
          CallExpression: (path) => {
            if (path.node.callee.type !== "Import") {
              return;
            }
            const argument = path.node.arguments[0];
            if (!types.isStringLiteral(argument)) {
              throw new Error("Expected a literal selected scene.");
            }
            // Preserve import/require resolution conditions; the SDK exposes different modules.
            path.replaceWith(
              types.callExpression(
                types.memberExpression(
                  types.callExpression(
                    types.memberExpression(
                      types.identifier("Promise"),
                      types.identifier("resolve")
                    ),
                    []
                  ),
                  types.identifier("then")
                ),
                [
                  types.arrowFunctionExpression(
                    [],
                    types.callExpression(types.identifier("dependencyImport"), [
                      argument,
                    ])
                  ),
                ]
              )
            );
          },
        },
      }),
    ],
  })?.code;
  if (!compiled) {
    throw new Error("Missing compiled native example.");
  }
  runInNewContext(compiled, {
    exports,
    dependencyImport: (specifier) => dependency(specifier, "import"),
    require: (specifier) =>
      specifier === "react" ||
      specifier.startsWith("react/") ||
      specifier.startsWith("@babel/runtime/")
        ? requireDependency(specifier)
        : dependency(specifier, "require"),
  });
  return exports;
};
const captureRendering = () => Promise.resolve();

for (const directory of ["src", "dist"]) {
  test.each(["mapbox-native", "maplibre-native"])(
    `${directory}: the %s scenario supplies bindings from its selected native entry`,
    (backend) => {
      const bindings = {
        Map: () => null,
        Source: () => null,
        Layer: () => null,
        Marker: () => null,
        MapProvider: () => null,
        useMap: () => ({}),
      };
      const extensions = {
        Images: () => null,
        UserLocation: () => null,
      };
      const factory = evaluate(
        directory,
        "scenarios/native-scene-components.ts",
        (name) => {
          if (name === "one-map-react/native-extensions") {
            return extensions;
          }
          if (name === "./capture-rendering.native.js") {
            return { captureRendering };
          }
          throw new Error(`Unexpected shared native dependency: ${name}`);
        }
      );
      const NativeCameraScreen = ({ components, doubleTap }) => {
        expect(components).toEqual({
          ...bindings,
          ...extensions,
          platform: "native",
          backend,
          captureRendering,
        });
        expect(doubleTap).toBe(backend === "maplibre-native");
        return createElement("p", null, backend);
      };
      const nativeAcceptance = evaluate(
        directory,
        "scenarios/NativeAcceptanceScene.tsx",
        (name) => {
          if (name === "react-native") {
            return { StyleSheet: { create: (styles) => styles } };
          }
          if (name === "./NativeCameraScreen.js") {
            return { NativeCameraScreen };
          }
          if (name.startsWith("./")) {
            return {};
          }
          throw new Error(`Unexpected native acceptance dependency: ${name}`);
        }
      );
      const selectedEntry = `one-map-react/${backend}`;
      const sceneFile =
        backend === "mapbox-native" ? "MapboxNative.tsx" : "MaplibreNative.tsx";
      const scene = evaluate(directory, `scenarios/${sceneFile}`, (name) => {
        if (name === selectedEntry) {
          return bindings;
        }
        if (name === "react-native") {
          return { NativeModules: {} };
        }
        if (name === "./native-scene-components.js") {
          return factory;
        }
        if (name === "./NativeAcceptanceScene.js") {
          return nativeAcceptance;
        }
        if (name.startsWith("./")) {
          return {};
        }
        throw new Error(`Unexpected scenario dependency: ${name}`);
      });
      const view = render(createElement(scene.App, { scenario: "tf04" }));
      expect(view.getByText(backend)).toBeDefined();
      view.unmount();
    }
  );

  test(`${directory}: native map import and absent token do not initialize either SDK; getters select upstream bound maps`, async () => {
    const imports = [];
    const mapbox = {
      Map: {
        backend: "mapbox-native",
      },
      setAccessToken: (token) => imports.push(`token:${token}`),
    };
    const maplibre = {
      Map: {
        backend: "maplibre-native",
      },
    };
    const module = evaluate(directory, "backends.native.ts", (name) => {
      imports.push(name);
      if (name === "one-map-react/mapbox-native") {
        return mapbox;
      }
      if (name === "one-map-react/maplibre-native") {
        return maplibre;
      }
      throw new Error(`Unexpected native dependency: ${name}`);
    });
    expect(imports).toEqual([]);
    await module.configureMapbox("");
    expect(imports).toEqual([]);
    expect(module.maps.mapbox).toBe(mapbox.Map);
    expect(module.maps.mapbox).toBe(mapbox.Map);
    expect(
      imports.every((value) => value === "one-map-react/mapbox-native")
    ).toBe(true);
    await module.configureMapbox("pk.fixture");
    expect(imports).not.toContain("one-map-react/maplibre-native");
    expect(imports).toContain("token:pk.fixture");
    expect(module.maps.maplibre).toBe(maplibre.Map);
    expect(module.maps.mapbox).toBe(mapbox.Map);
  });
  test.each(["mapbox", "maplibre"])(
    `${directory}: native acceptance evaluates only selected %s scene and retires camera observation before switching`,
    async (backend) => {
      const imports = [];
      const steps = [];
      const sdkCameras = {
        mapbox: { esm: {}, cjs: {} },
        maplibre: { esm: {}, cjs: {} },
      };
      const module = evaluate(
        directory,
        "acceptance.native.tsx",
        (name, condition) => {
          imports.push(name);
          if (name === "react-native") {
            return {
              Text: ({ children }) => createElement("span", null, children),
            };
          }
          if (name === "./scenarios/tf10-camera-observer.js") {
            return {
              observeAcceptanceCamera: (scenario, selected, cameras) => {
                if (scenario !== "tf09") {
                  return () => {};
                }
                expect(Object.keys(cameras)).toEqual([selected]);
                expect(cameras[selected]).toBe(sdkCameras[selected].esm);
                steps.push(`observe:${selected}`);
                return () => {
                  steps.push(`retire:${selected}`);
                };
              },
            };
          }
          if (
            name === "./scenarios/MapboxNative.js" ||
            name === "./scenarios/MaplibreNative.js"
          ) {
            const selected = /Mapbox/i.test(name) ? "mapbox" : "maplibre";
            return {
              App: () => {
                steps.push(`scene:${selected}`);
                return createElement("div", null, selected);
              },
            };
          }
          if (
            name === "@rnmapbox/maps" ||
            name === "@maplibre/maplibre-react-native"
          ) {
            return {
              Camera:
                sdkCameras[name === "@rnmapbox/maps" ? "mapbox" : "maplibre"][
                  condition === "import" ? "esm" : "cjs"
                ],
            };
          }
          throw new Error(`Unexpected acceptance dependency: ${name}`);
        }
      );
      expect(imports.filter((name) => name !== "react-native")).toEqual([
        "./scenarios/tf10-camera-observer.js",
      ]);
      let mounted;
      await act(async () => {
        mounted = render(
          createElement(module.NativeAcceptance, {
            backend,
            scenario: "tf08-storage",
          })
        );
      });
      expect(imports).not.toContain(
        backend === "mapbox"
          ? "./scenarios/MaplibreNative.js"
          : "./scenarios/MapboxNative.js"
      );
      expect(imports).not.toContain("@rnmapbox/maps");
      expect(imports).not.toContain("@maplibre/maplibre-react-native");
      await act(async () => {
        mounted.rerender(
          createElement(module.NativeAcceptance, {
            backend,
            scenario: "tf09",
          })
        );
      });
      expect(imports).toContain(
        backend === "mapbox"
          ? "@rnmapbox/maps"
          : "@maplibre/maplibre-react-native"
      );
      const observeIndex = steps.indexOf(`observe:${backend}`);
      expect(steps.slice(observeIndex + 1)).toContain(`scene:${backend}`);
      const other = backend === "mapbox" ? "maplibre" : "mapbox";
      await act(async () => {
        mounted.rerender(
          createElement(module.NativeAcceptance, {
            backend: other,
            scenario: "tf09",
          })
        );
      });
      expect(steps.indexOf(`retire:${backend}`)).toBeLessThan(
        steps.indexOf(`observe:${other}`)
      );
      await act(async () => {
        mounted.unmount();
      });
      expect(steps.at(-1)).toBe(`retire:${other}`);
    }
  );

  test(`${directory}: a retired lazy scene cannot mount after its import settles`, async () => {
    const steps = [];
    let resolveMapbox;
    const pendingMapbox = new Promise((resolve) => {
      resolveMapbox = resolve;
    });
    const scene = (backend) => ({
      App: () => {
        steps.push(`scene:${backend}`);
        return createElement("div", null, backend);
      },
    });
    const module = evaluate(directory, "acceptance.native.tsx", (name) => {
      if (name === "react-native") {
        return {
          Text: ({ children }) => createElement("span", null, children),
        };
      }
      if (name === "./scenarios/tf10-camera-observer.js") {
        return {
          observeAcceptanceCamera: (_scenario, selected, cameras) => {
            expect(cameras[selected]).toBeDefined();
            steps.push(`observe:${selected}`);
            return () => {
              steps.push(`retire:${selected}`);
            };
          },
        };
      }
      if (name === "./scenarios/MapboxNative.js") {
        return pendingMapbox;
      }
      if (name === "./scenarios/MaplibreNative.js") {
        return scene("maplibre");
      }
      if (
        name === "@rnmapbox/maps" ||
        name === "@maplibre/maplibre-react-native"
      ) {
        return { Camera: {} };
      }
      throw new Error(`Unexpected acceptance dependency: ${name}`);
    });
    let mounted;
    await act(async () => {
      mounted = render(
        createElement(module.NativeAcceptance, {
          backend: "mapbox",
          scenario: "tf09",
        })
      );
    });
    expect(mounted.getByText("Loading acceptance scenario…")).toBeDefined();
    await act(async () => {
      mounted.rerender(
        createElement(module.NativeAcceptance, {
          backend: "maplibre",
          scenario: "tf09",
        })
      );
    });
    await act(async () => {
      resolveMapbox(scene("mapbox"));
    });
    expect(steps).not.toContain("scene:mapbox");
    expect(steps.indexOf("retire:mapbox")).toBeLessThan(
      steps.indexOf("observe:maplibre")
    );
    expect(mounted.getByText("maplibre")).toBeDefined();
    await act(async () => {
      mounted.unmount();
    });
    expect(steps.at(-1)).toBe("retire:maplibre");
  });
  test.each(["resolve", "reject"])(
    `${directory}: a retired selected-camera import %s cannot attach an observer or scene`,
    async (settlement) => {
      const steps = [];
      let resolveCamera, rejectCamera;
      const pending = new Promise((resolve, reject) => {
        resolveCamera = resolve;
        rejectCamera = reject;
      });
      const module = evaluate(
        directory,
        "acceptance.native.tsx",
        (name, condition) => {
          if (name === "react-native") {
            return {
              Text: ({ children }) => createElement("span", null, children),
            };
          }
          if (name === "./scenarios/tf10-camera-observer.js") {
            return {
              observeAcceptanceCamera: (_scenario, backend, cameras) => {
                expect(Object.keys(cameras)).toEqual([backend]);
                steps.push(`observe:${backend}`);
                return () => steps.push(`retire:${backend}`);
              },
            };
          }
          if (name === "@rnmapbox/maps") {
            expect(condition).toBe("import");
            return pending;
          }
          if (name === "@maplibre/maplibre-react-native") {
            expect(condition).toBe("import");
            return { Camera: {} };
          }
          if (
            name === "./scenarios/MapboxNative.js" ||
            name === "./scenarios/MaplibreNative.js"
          ) {
            const selected = /Mapbox/i.test(name) ? "mapbox" : "maplibre";
            return {
              App: () => {
                steps.push(`scene:${selected}`);
                return createElement("div", null, selected);
              },
            };
          }
          throw new Error(`Unexpected dependency: ${name}`);
        }
      );
      let mounted;
      await act(async () => {
        mounted = render(
          createElement(module.NativeAcceptance, {
            backend: "mapbox",
            scenario: "tf09",
          })
        );
      });
      expect(steps).toEqual([]);
      await act(async () => {
        mounted.rerender(
          createElement(module.NativeAcceptance, {
            backend: "maplibre",
            scenario: "tf09",
          })
        );
      });
      await act(async () => {
        if (settlement === "resolve") {
          resolveCamera({ Camera: {} });
        } else {
          rejectCamera(new Error("Retired SDK import failed"));
        }
      });
      expect(steps).not.toContain("observe:mapbox");
      expect(steps).not.toContain("scene:mapbox");
      expect(mounted.getByText("maplibre")).toBeDefined();
      await act(async () => {
        mounted.unmount();
      });
      expect(steps.at(-1)).toBe("retire:maplibre");
    }
  );

  test(`${directory}: current camera import failure surfaces without mounting a scene`, async () => {
    class Boundary extends Component {
      state = { error: null };
      static getDerivedStateFromError = (error) => ({ error });
      render = () =>
        this.state.error
          ? createElement("p", null, String(this.state.error))
          : this.props.children;
    }
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    let mounted;
    try {
      const module = evaluate(
        directory,
        "acceptance.native.tsx",
        (name, condition) => {
          if (name === "react-native") {
            return {
              Text: ({ children }) => createElement("span", null, children),
            };
          }
          if (name === "./scenarios/tf10-camera-observer.js") {
            return {
              observeAcceptanceCamera: () => {
                throw new Error("Observer must not attach");
              },
            };
          }
          expect(name).toBe("@rnmapbox/maps");
          expect(condition).toBe("import");
          return Promise.reject(new Error("Selected camera import failed"));
        }
      );
      await act(async () => {
        mounted = render(
          createElement(
            Boundary,
            null,
            createElement(module.NativeAcceptance, {
              backend: "mapbox",
              scenario: "tf09",
            })
          )
        );
      });
      expect(mounted.getByText(/Selected camera import failed/)).toBeDefined();
    } finally {
      mounted?.unmount();
      errorLog.mockRestore();
    }
  });
}
