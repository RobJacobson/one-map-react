import { afterEach, describe, expect, jest, test } from "@jest/globals";
import { WrapperOfflineManager as Mapbox } from "one-map-react/mapbox-native";
import { WrapperOfflineManager as Maplibre } from "one-map-react/maplibre-native";

import { createMapboxOfflineCommands } from "../../example-map/src/scenarios/mapbox-offline-commands.js";
import { createMaplibreOfflineCommands } from "../../example-map/src/scenarios/maplibre-offline-commands.js";

const noop = (): void => {};

const rejectionMessage = (error: unknown): string => {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  throw error;
};

jest.mock("one-map-react/mapbox-native", () => ({
  WrapperOfflineManager: {
    getPacks: jest.fn(),
    getPack: jest.fn(),
    createPack: jest.fn(),
    subscribe: jest.fn(),
    unsubscribe: jest.fn(),
    deletePack: jest.fn(),
    invalidatePack: jest.fn(),
  },
}));
jest.mock("one-map-react/maplibre-native", () => ({
  WrapperOfflineManager: {
    getPacks: jest.fn(),
    getPack: jest.fn(),
    createPack: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    deletePack: jest.fn(),
    invalidatePack: jest.fn(),
  },
}));

type MapboxPack = NonNullable<Awaited<ReturnType<typeof Mapbox.getPack>>>;
type MaplibrePack = Awaited<ReturnType<typeof Maplibre.getPack>>;

const downloadedResources = {
  percentage: 100,
  completedResourceCount: 1,
  completedResourceSize: 42,
  completedTileCount: 1,
  completedTileSize: 42,
  requiredResourceCount: 1,
};
const mapboxStatus = {
  ...downloadedResources,
  name: "native-name",
  state: 2,
};
const mapboxProgressStatus = {
  ...mapboxStatus,
  state: "complete",
  erroredResourceCount: 0,
  loadedResourceCount: 1,
  loadedResourceSize: 42,
} satisfies Parameters<Parameters<typeof Mapbox.subscribe>[1]>[1];
const maplibreStatus = {
  ...downloadedResources,
  id: "generated",
  state: "complete",
} satisfies Awaited<ReturnType<MaplibrePack["status"]>>;
const mapboxPackFixture = {
  name: mapboxStatus.name,
  metadata: {
    oneMapReactOffline: { version: 1, id: "saved" },
    user: { retained: true },
  },
  status: jest.fn(async () => mapboxStatus),
  pause: jest.fn(async () => {}),
  resume: jest.fn(async () => {}),
} satisfies Pick<
  MapboxPack,
  "name" | "metadata" | "status" | "pause" | "resume"
>;
const publicMapboxPack: Pick<
  MapboxPack,
  "name" | "metadata" | "status" | "pause" | "resume"
> = mapboxPackFixture;
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The mocked manager supplies the public pack surface used by the command factory.
const mapboxPack = publicMapboxPack as MapboxPack;
const maplibrePack = {
  id: maplibreStatus.id,
  bounds: [-10, -10, 10, 10],
  metadata: {
    oneMapReactOffline: { version: 1, id: "saved" },
    user: { retained: true },
  },
  status: jest.fn(async () => maplibreStatus),
  pause: jest.fn(async () => {}),
  resume: jest.fn(async () => {}),
} satisfies MaplibrePack;

const mockSavedPacks = (librePack: MaplibrePack = maplibrePack) => {
  jest.mocked(Mapbox.getPacks).mockResolvedValue([mapboxPack]);
  jest.mocked(Mapbox.getPack).mockResolvedValue(mapboxPack);
  jest.mocked(Maplibre.getPacks).mockResolvedValue([librePack]);
  jest.mocked(Maplibre.getPack).mockResolvedValue(librePack);
};

afterEach(() => {
  jest.resetAllMocks();
});

describe("U11 selected offline application commands", () => {
  test("read-only discovery retains native names, generated IDs and legacy user data", async () => {
    mockSavedPacks();
    for (const commands of [
      createMapboxOfflineCommands(),
      createMaplibreOfflineCommands(),
    ]) {
      const records = await commands.command("offline-list");
      expect(records).toEqual([
        expect.objectContaining({ id: "saved", user: { retained: true } }),
      ]);
      await commands.command("offline-status", { id: "saved" });
      commands.dispose();
    }
    expect(Mapbox.getPack).toHaveBeenCalledWith("native-name");
    expect(Maplibre.getPack).toHaveBeenCalledWith("generated");
    expect(Mapbox.createPack).not.toHaveBeenCalled();
    expect(Maplibre.createPack).not.toHaveBeenCalled();
    expect(Mapbox.deletePack).not.toHaveBeenCalled();
    expect(Maplibre.deletePack).not.toHaveBeenCalled();
    expect(Mapbox.unsubscribe).not.toHaveBeenCalled();
    expect(Maplibre.removeListener).not.toHaveBeenCalled();
  });

  test("discovery failure propagates and never becomes an empty index", async () => {
    const error = new Error("database unavailable");
    jest.mocked(Mapbox.getPacks).mockRejectedValue(error);
    jest.mocked(Maplibre.getPacks).mockRejectedValue(error);
    await expect(
      createMapboxOfflineCommands().command("offline-list")
    ).rejects.toBe(error);
    await expect(
      createMaplibreOfflineCommands().command("offline-list")
    ).rejects.toBe(error);
  });

  test.each([
    ["RNMapbox", createMapboxOfflineCommands, Mapbox.createPack],
    [
      "MapLibre React Native",
      createMaplibreOfflineCommands,
      Maplibre.createPack,
    ],
  ])(
    "%s can subscribe after a malformed create identity",
    async (_backend, createCommands, createPack) => {
      mockSavedPacks();
      const commands = createCommands();
      try {
        await expect(
          commands.command("offline-create", { id: "\uD800" })
        ).rejects.toThrow(URIError);
        expect(createPack).not.toHaveBeenCalled();
        await expect(
          commands.command("offline-subscribe", { id: "saved" })
        ).resolves.toBeNull();
      } finally {
        commands.dispose();
      }
    }
  );

  test("both backends can observe the same native key with independent event histories", async () => {
    const sameKeyPack: MaplibrePack = {
      ...maplibrePack,
      id: mapboxStatus.name,
    };
    const sameKeyStatus = { ...maplibreStatus, id: sameKeyPack.id };
    mockSavedPacks(sameKeyPack);
    jest.mocked(mapboxPack.status).mockResolvedValue(mapboxStatus);
    jest.mocked(sameKeyPack.status).mockResolvedValue(sameKeyStatus);

    const mapbox = createMapboxOfflineCommands();
    const maplibre = createMaplibreOfflineCommands();
    const replacement = createMapboxOfflineCommands();
    const value = { id: "saved" };
    try {
      await Promise.all([
        mapbox.command("offline-subscribe", value),
        maplibre.command("offline-subscribe", value),
      ]);
      const [mapboxKey, mapboxProgress, mapboxError] = jest.mocked(
        Mapbox.subscribe
      ).mock.calls[0];
      const [maplibreKey, maplibreProgress, maplibreError] = jest.mocked(
        Maplibre.addListener
      ).mock.calls[0];
      expect(mapboxKey).toBe(maplibreKey);

      const mapboxFailure = { name: mapboxKey, message: "RNMapbox error" };
      const maplibreFailure = { id: maplibreKey, message: "MapLibre error" };
      mapboxProgress(mapboxPack, mapboxProgressStatus);
      mapboxError?.(mapboxPack, mapboxFailure);
      await expect(mapbox.command("offline-unsubscribe", value)).resolves.toBe(
        null
      );
      expect(Mapbox.unsubscribe).toHaveBeenCalledWith(mapboxKey);
      expect(Maplibre.removeListener).not.toHaveBeenCalled();
      mapboxProgress(mapboxPack, { ...mapboxProgressStatus, percentage: 0 });
      mapboxError?.(mapboxPack, mapboxFailure);
      maplibreProgress(sameKeyPack, sameKeyStatus);
      maplibreError(sameKeyPack, maplibreFailure);

      await expect(mapbox.command("offline-status", value)).resolves.toEqual({
        pack: expect.objectContaining({ id: value.id, nativeId: mapboxKey }),
        status: mapboxStatus,
        progress: [mapboxProgressStatus],
        errors: 1,
        errorMessages: [mapboxFailure],
      });
      await expect(maplibre.command("offline-status", value)).resolves.toEqual({
        pack: expect.objectContaining({ id: value.id, nativeId: maplibreKey }),
        status: sameKeyStatus,
        progress: [sameKeyStatus],
        errors: 1,
        errorMessages: [maplibreFailure],
      });
      await expect(
        replacement.command("offline-status", value)
      ).resolves.toMatchObject({ progress: [], errors: 0, errorMessages: [] });
    } finally {
      mapbox.dispose();
      maplibre.dispose();
      replacement.dispose();
    }
  });

  test("RNMapbox creation uses SDK names and NE/SW bounds and preserves persisted failures", async () => {
    jest
      .mocked(Mapbox.getPacks)
      .mockResolvedValueOnce([mapboxPack])
      .mockResolvedValue([]);
    jest
      .mocked(Mapbox.createPack)
      .mockRejectedValue(new Error("persisted then failed"));
    const commands = createMapboxOfflineCommands();
    await expect(
      commands.command("offline-create", { id: "native-name" })
    ).rejects.toThrow("already exists");
    expect(Mapbox.createPack).not.toHaveBeenCalled();
    await expect(
      commands.command("offline-create", { id: "new" })
    ).rejects.toThrow("persisted then failed");
    expect(Mapbox.createPack).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "new",
        bounds: [
          [10, 10],
          [-10, -10],
        ],
        metadata: expect.objectContaining({ regionId: "new" }),
      }),
      expect.any(Function),
      expect.any(Function)
    );
    expect(Mapbox.unsubscribe).toHaveBeenCalledWith("new");
    expect(Mapbox.deletePack).not.toHaveBeenCalled();
  });

  test("MapLibre creation uses flat bounds and recovers its generated key after persistence failure", async () => {
    const persisted = {
      ...maplibrePack,
      metadata: { regionId: "new" },
    };
    jest
      .mocked(Maplibre.getPacks)
      .mockResolvedValueOnce([])
      .mockResolvedValue([persisted]);
    jest
      .mocked(Maplibre.createPack)
      .mockRejectedValue(new Error("observer setup failed"));
    const commands = createMaplibreOfflineCommands();
    await expect(
      commands.command("offline-create", { id: "new" })
    ).rejects.toThrow("observer setup failed");
    expect(Maplibre.createPack).toHaveBeenCalledWith(
      expect.objectContaining({
        bounds: [-10, -10, 10, 10],
        metadata: expect.objectContaining({ regionId: "new" }),
      }),
      expect.any(Function),
      expect.any(Function)
    );
    expect(Maplibre.removeListener).toHaveBeenCalledWith("generated");
    expect(Maplibre.deletePack).not.toHaveBeenCalled();
    expect(await commands.command("offline-list")).toEqual([
      expect.objectContaining({ id: "new", nativeId: "generated" }),
    ]);
  });

  test("RNMapbox teardown during async subscription removes only its key and suppresses late callbacks", async () => {
    jest.mocked(Mapbox.getPacks).mockResolvedValue([mapboxPack]);
    jest.mocked(Mapbox.getPack).mockResolvedValue(mapboxPack);
    let finish = noop;
    jest.mocked(Mapbox.subscribe).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );
    const commands = createMapboxOfflineCommands();
    const pending = commands.command("offline-subscribe", { id: "saved" });
    const rejected = expect(pending).rejects.toThrow("detached");
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    commands.dispose();
    finish();
    await rejected;
    const [, progress, error] = jest.mocked(Mapbox.subscribe).mock.calls[0];
    progress(mapboxPack, {
      name: "native-name",
      state: "active",
      percentage: null,
    });
    error?.(mapboxPack, { name: "native-name", message: "stale" });
    expect(Mapbox.unsubscribe).toHaveBeenCalledWith("native-name");
    expect(
      jest
        .mocked(Mapbox.unsubscribe)
        .mock.calls.every((args: Array<unknown>) => args[0] === "native-name")
    ).toBe(true);
  });

  test("MapLibre failed subscription releases its key and allows an explicit retry", async () => {
    jest.mocked(Maplibre.getPacks).mockResolvedValue([maplibrePack]);
    jest.mocked(Maplibre.getPack).mockResolvedValue(maplibrePack);
    jest
      .mocked(Maplibre.addListener)
      .mockRejectedValueOnce(new Error("SDK observer failure"))
      .mockResolvedValue(undefined);
    const commands = createMaplibreOfflineCommands();
    await expect(
      commands.command("offline-subscribe", { id: "saved" })
    ).rejects.toThrow("SDK observer failure");
    expect(Maplibre.removeListener).toHaveBeenCalledWith("generated");
    await commands.command("offline-subscribe", { id: "saved" });
    await expect(
      commands.command("offline-duplicate", { id: "saved" })
    ).rejects.toThrow("already exists");
    expect(Maplibre.removeListener).toHaveBeenCalledTimes(1);
    commands.dispose();
    expect(Maplibre.removeListener).toHaveBeenCalledTimes(2);
  });
  test("MapLibre teardown before creation reveals its generated ID releases the eventual observer", async () => {
    const created = {
      ...maplibrePack,
      metadata: { regionId: "new" },
    };
    jest
      .mocked(Maplibre.getPacks)
      .mockResolvedValueOnce([])
      .mockResolvedValue([created]);
    let finish: (pack: MaplibrePack) => void = noop;
    jest.mocked(Maplibre.createPack).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const commands = createMaplibreOfflineCommands();
    const pending = commands.command("offline-create", { id: "new" });
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    commands.dispose();
    expect(Maplibre.removeListener).not.toHaveBeenCalled();
    finish(created);
    await pending;
    expect(Maplibre.removeListener).toHaveBeenCalledWith("generated");
    expect(Maplibre.deletePack).not.toHaveBeenCalled();
  });

  test("MapLibre late subscription rejection after disposal keeps errors stale and releases only its key", async () => {
    jest.mocked(Maplibre.getPacks).mockResolvedValue([maplibrePack]);
    jest.mocked(Maplibre.getPack).mockResolvedValue(maplibrePack);
    let rejectSetup: (error: Error) => void = noop;
    jest.mocked(Maplibre.addListener).mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectSetup = reject;
        })
    );
    const commands = createMaplibreOfflineCommands();
    const pending = commands.command("offline-subscribe", { id: "saved" });
    const rejection = expect(pending).rejects.toThrow("late setup failure");
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    commands.dispose();
    const [, progress, error] = jest.mocked(Maplibre.addListener).mock.calls[0];
    progress(maplibrePack, {
      id: "generated",
      state: "active",
      percentage: 3,
      completedResourceCount: 0,
      completedResourceSize: 0,
      completedTileCount: 0,
      completedTileSize: 0,
      requiredResourceCount: 1,
    });
    error(maplibrePack, { id: "generated", message: "stale" });
    rejectSetup(new Error("late setup failure"));
    await rejection;
    expect(
      jest
        .mocked(Maplibre.removeListener)
        .mock.calls.every(([id]) => id === "generated")
    ).toBe(true);
    expect(Maplibre.deletePack).not.toHaveBeenCalled();
  });
});

for (const backend of ["mapbox", "maplibre"] as const) {
  for (const outcome of ["resolve", "reject"] as const) {
    test(`${backend} blocks replacement until disposed subscription ${outcome}s, then stale callbacks preserve the new owner`, async () => {
      const slots = new Map<string, () => void>();
      let finish = noop;
      let fail: (error: Error) => void = noop;
      const setup = new Promise<void>((resolve, reject) => {
        finish = resolve;
        fail = reject;
      });
      let firstSetup = true;
      if (backend === "mapbox") {
        jest.mocked(Mapbox.getPacks).mockResolvedValue([mapboxPack]);
        jest.mocked(Mapbox.getPack).mockResolvedValue(mapboxPack);
        jest
          .mocked(Mapbox.subscribe)
          .mockImplementation((id, progress, error) => {
            slots.set(id, () => {
              progress(mapboxPack, {
                name: id,
                state: "active",
                percentage: null,
              });
              error?.(mapboxPack, { name: id, message: "old callback" });
            });
            const pending = firstSetup ? setup : Promise.resolve();
            firstSetup = false;
            return pending;
          });
        jest.mocked(Mapbox.unsubscribe).mockImplementation((id: string) => {
          slots.delete(id);
        });
      } else {
        jest.mocked(Maplibre.getPacks).mockResolvedValue([maplibrePack]);
        jest.mocked(Maplibre.getPack).mockResolvedValue(maplibrePack);
        jest
          .mocked(Maplibre.addListener)
          .mockImplementation((id, progress, error) => {
            slots.set(id, () => {
              progress(maplibrePack, {
                id,
                state: "active",
                percentage: 1,
                completedResourceCount: 0,
                completedResourceSize: 0,
                completedTileCount: 0,
                completedTileSize: 0,
                requiredResourceCount: 1,
              });
              error(maplibrePack, { id, message: "old callback" });
            });
            const pending = firstSetup ? setup : Promise.resolve();
            firstSetup = false;
            return pending;
          });
        jest.mocked(Maplibre.removeListener).mockImplementation((id) => {
          slots.delete(id);
        });
      }
      const createCommands =
        backend === "mapbox"
          ? createMapboxOfflineCommands
          : createMaplibreOfflineCommands;
      const old = createCommands();
      const replacement = createCommands();
      const pending = old
        .command("offline-subscribe", { id: "saved" })
        .catch(() => undefined);
      await expect(old.command("offline-list")).rejects.toThrow(
        "already pending"
      );
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      const stale = [...slots.values()][0];
      old.dispose();
      await expect(old.command("offline-list")).rejects.toThrow("detached");
      const claim = await replacement
        .command("offline-subscribe", { id: "saved" })
        .then(() => "accepted", rejectionMessage);
      if (outcome === "resolve") {
        finish();
      } else {
        fail(new Error("late setup failure"));
      }
      await pending;
      try {
        expect(claim).toMatch(/active or pending/);
        await replacement.command("offline-subscribe", { id: "saved" });
        const current = [...slots.values()][0];
        stale();
        old.dispose();
        expect([...slots.values()]).toEqual([current]);
      } finally {
        old.dispose();
        replacement.dispose();
      }
    });
  }
}

for (const outcome of ["resolve", "reject"] as const) {
  test(`MapLibre pending generated-ID creation ${outcome} blocks replacement until SDK listener setup settles`, async () => {
    const created = {
      ...maplibrePack,
      metadata: { regionId: "new" },
    };
    const slots = new Map<string, () => void>();
    let finish = noop;
    let fail: (error: Error) => void = noop;
    const nativeObserver = new Promise<void>((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
    let persisted = false;
    let stale = noop;
    jest
      .mocked(Maplibre.getPacks)
      .mockImplementation(async () => (persisted ? [created] : []));
    jest.mocked(Maplibre.getPack).mockResolvedValue(created);
    jest.mocked(Maplibre.removeListener).mockImplementation((id) => {
      slots.delete(id);
    });
    jest
      .mocked(Maplibre.createPack)
      .mockImplementation(async (_options, progress, error) => {
        // Native persistence exposes the generated ID before the SDK installs its listener.
        persisted = true;
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 0);
        });
        stale = () => {
          progress(created, {
            id: created.id,
            state: "active",
            percentage: 1,
            completedResourceCount: 0,
            completedResourceSize: 0,
            completedTileCount: 0,
            completedTileSize: 0,
            requiredResourceCount: 1,
          });
          error(created, { id: created.id, message: "old create callback" });
        };
        slots.set(created.id, stale);
        await nativeObserver;
        return created;
      });
    jest.mocked(Maplibre.addListener).mockImplementation(async (id) => {
      slots.set(id, () => {});
    });
    const old = createMaplibreOfflineCommands();
    const replacement = createMaplibreOfflineCommands();
    const pending = old
      .command("offline-create", { id: "new" })
      .catch(() => undefined);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    old.dispose();
    const claim = await replacement
      .command("offline-subscribe", { id: "new" })
      .then(() => "accepted", rejectionMessage);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    if (outcome === "resolve") {
      finish();
    } else {
      fail(new Error("persisted observer failure"));
    }
    await pending;
    try {
      expect(claim).toMatch(/active or pending/);
      await replacement.command("offline-subscribe", { id: "new" });
      const current = [...slots.values()][0];
      stale();
      old.dispose();
      expect([...slots.values()]).toEqual([current]);
      expect(Maplibre.deletePack).not.toHaveBeenCalled();
      expect(await replacement.command("offline-list")).toEqual([
        expect.objectContaining({ id: "new", nativeId: "generated" }),
      ]);
    } finally {
      old.dispose();
      replacement.dispose();
    }
  });
}
