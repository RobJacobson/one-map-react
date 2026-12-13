import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { runInNewContext } from "node:vm";

import { transformSync } from "@babel/core";

const root = resolve(import.meta.dirname, "../..");
const libraryRequire = createRequire(
  join(root, "packages/one-map-react/package.json")
);
const rnRoot = resolve(
  process.argv[2] ??
    dirname(libraryRequire.resolve("@rnmapbox/maps/package.json"))
);
const mlRoot = resolve(
  process.argv[3] ??
    dirname(
      libraryRequire.resolve("@maplibre/maplibre-react-native/package.json")
    )
);
const requireHelper = createRequire(import.meta.url);

// Helpers precede the eager checks so their const bindings are initialized.
/** Extracts one native operation so assertions cannot match unrelated methods. */
const nativeSection = (source, start, end) => {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first, `Native section missing: ${start}`);
  return source.slice(first, last);
};

/** Verifies shipped patches reconstruct the inspected installed peer files. */
const verifyPeerPatch = (peerRoot, filename) => {
  const patchFile = resolve(root, "packages/one-map-react/patches", filename);
  const patch = readFileSync(patchFile, "utf8");
  const files = [...patch.matchAll(/^diff --git a\/.* b\/(.+)$/gm)].map(
    (match) => match[1]
  );
  assert.ok(files.length > 0, `${filename} contains no changes`);
  const temporary = mkdtempSync(join(tmpdir(), "one-map-peer-patch-"));

  try {
    for (const file of files) {
      const target = join(temporary, file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(peerRoot, file), target);
    }
    for (const flags of [["--reverse"], ["--check"], []]) {
      const result = spawnSync("git", ["apply", ...flags, patchFile], {
        cwd: temporary,
        encoding: "utf8",
      });
      if (result.error) {
        throw result.error;
      }
      assert.equal(result.status, 0, `${filename}: ${result.stderr}`);
    }
    for (const file of files) {
      assert.deepEqual(
        readFileSync(join(temporary, file)),
        readFileSync(join(peerRoot, file)),
        `Patch output differs: ${filename} ${file}`
      );
    }
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
};

for (const file of [
  "src/modules/snapshot/SnapshotOptions.ts",
  "lib/module/modules/snapshot/SnapshotOptions.js",
]) {
  const filename = resolve(rnRoot, file);
  const compiled = transformSync(readFileSync(filename, "utf8"), {
    filename,
    configFile: resolve(root, "babel.config.cjs"),
  }).code;
  const exports = {};
  runInNewContext(compiled, {
    exports,
    require: (name) => {
      if (name.startsWith("@babel/runtime/helpers/")) {
        return requireHelper(name);
      }
      if (name === "react-native") {
        return {
          NativeModules: {
            RNMBXModule: { StyleURL: { Street: "fixture://style" } },
          },
        };
      }
      if (/geoUtils(?:\.js)?$/.test(name)) {
        return {
          makePoint: (coordinates) => ({ type: "Point", coordinates }),
          makeFeatureCollection: (features) => ({
            type: "FeatureCollection",
            features,
          }),
        };
      }
      if (/utils(?:\/index\.js)?$/.test(name)) {
        return { toJSONString: JSON.stringify };
      }
      throw new Error(`Unexpected snapshot dependency: ${name}`);
    },
  });
  const defaults = { centerCoordinate: [0, 0] };
  assert.equal(
    new exports.default({ ...defaults, zoomLevel: 0 }).toJSON().zoomLevel,
    0,
    file
  );
  assert.equal(new exports.default(defaults).toJSON().zoomLevel, 16, file);
}

const android = readFileSync(
  resolve(
    mlRoot,
    "android/src/main/java/org/maplibre/reactnative/modules/MLRNStaticMapModule.kt"
  ),
  "utf8"
);
assert.match(
  android,
  /\) \{ error ->[\s\S]*snapshotterMap\.remove\(snapshotterID\)[\s\S]*promise\.reject/
);
assert.match(
  android,
  /if \(result == null\) \{\s*snapshotterMap\.remove\(snapshotterID\)/
);
assert.match(android, /options\.withPixelRatio\(1f\)/);
const ios = readFileSync(
  resolve(mlRoot, "ios/modules/static-map/MLRNStaticMapModule.mm"),
  "utf8"
);
assert.match(ios, /mapSnapshotOptions\.scale = 1\.0/);

for (const [file, start, end] of [
  [
    resolve(rnRoot, "ios/RNMBX/Offline/RNMBXOfflineModule.swift"),
    "func getPackStatus(",
    "func resumePackDownload(",
  ],
  [
    resolve(
      rnRoot,
      "android/src/main/java/com/rnmapbox/rnmbx/modules/RNMBXOfflineModule.kt"
    ),
    "fun getPackStatus(",
    "fun resumePackDownload(",
  ],
]) {
  const status = nativeSection(readFileSync(file, "utf8"), start, end);
  // Reading status may construct a response, but must never replace the native
  // pack that owns a running download's cancellation handles.
  assert.doesNotMatch(
    status,
    /TileRegionPack\(|tileRegionPacks\s*\[[^\]]+\]\s*=/
  );
  assert.match(status, /_makeRegionStatusPayload\(/);
  assert.match(status, /tileRegionPacks\[name\]\?\.state/);
  assert(
    status.indexOf("_makeRegionStatusPayload(pack") >= 0 &&
      status.indexOf("_makeRegionStatusPayload(pack") <
        status.search(/tileStore\.(?:getTileRegion|tileRegion)\(/),
    "Live pack status must resolve before consulting persistent tile regions"
  );
}

const mlOffline = readFileSync(
  resolve(
    mlRoot,
    "android/src/main/java/org/maplibre/reactnative/modules/MLRNOfflineModule.kt"
  ),
  "utf8"
);

// The JavaScript methods must have callable native bindings on both platforms.
for (const [platform, extension, prefix] of [
  ["android/src/main/java/com/rnmapbox/rnmbx/modules", "kt", "fun"],
  ["ios/RNMBX/Offline", "swift", "func"],
]) {
  const offline = readFileSync(
    resolve(rnRoot, `${platform}/RNMBXOfflineModule.${extension}`),
    "utf8"
  );
  const invalidate = nativeSection(
    offline,
    `${prefix} invalidatePack(`,
    `${prefix} resumePackDownload(`
  );
  assert.match(invalidate, /startLoading\([\s\S]*acceptExpired\s*[=:] false/);
  assert.match(
    offline,
    /acceptExpired\(acceptExpired\)|acceptExpired: acceptExpired/
  );
  // Cached counts cannot complete a refresh while its SDK callbacks are active.
  assert.match(
    offline,
    /state == (?:TileRegionPackState.UNKNOWN|\.unknown).*progress.hasCompleted\(\)/
  );
  assert.match(offline, /generation/);
  // Recreating the same pack ID must not reuse a cancelled load's generation.
  assert.match(offline, /nextLoadGeneration/);
}
const iosOfflineBridge = readFileSync(
  resolve(rnRoot, "ios/RNMBX/Offline/RNMBXOfflineModule.m"),
  "utf8"
);
assert.match(iosOfflineBridge, /RCT_EXTERN_METHOD\(invalidatePack:/);
assert.match(iosOfflineBridge, /RCT_EXTERN_METHOD\(clearAmbientCache:/);
assert.match(iosOfflineBridge, /RCT_EXTERN_METHOD\(mergeOfflineRegions:/);
for (const [directory, extension, prefix] of [
  ["ios/RNMBX/Offline", "swift", "func"],
  ["android/src/main/java/com/rnmapbox/rnmbx/modules", "kt", "fun"],
]) {
  const offline = readFileSync(
    resolve(rnRoot, `${directory}/RNMBXOfflineModule.${extension}`),
    "utf8"
  );
  const clear = nativeSection(
    offline,
    `${prefix} clearAmbientCache(`,
    `${prefix} mergeOfflineRegions(`
  );
  assert.match(clear, /MapboxMap\.clearData/);
  assert.match(clear, /tileStore\.clearAmbientCache/);
  assert.doesNotMatch(clear, /resetDatabase|removeTileRegion|removeStylePack/);
  const merge = nativeSection(
    offline,
    `${prefix} mergeOfflineRegions(`,
    `${prefix} migrateOfflineCache(`
  );
  assert.match(merge, /invalid_database_path/);
  assert.match(merge, /mergeOfflineDatabase/);
}
const mlIosOffline = readFileSync(
  resolve(mlRoot, "ios/modules/offline/MLRNOfflineModule.mm"),
  "utf8"
);
const mlMerge = nativeSection(
  mlIosOffline,
  "- (void)mergeOfflineRegions:",
  "- (void)getPacks:"
);
assert.match(
  mlMerge,
  /fileExistsAtPath:[\s\S]*isReadableFileAtPath:[\s\S]*invalid_database_path[\s\S]*addContentsOfFile:/
);
const mlReset = nativeSection(
  mlIosOffline,
  "- (void)resetDatabase:",
  "- (void)getPackStatus:"
);
assert.match(
  mlReset,
  /\[pack suspend\][\s\S]*resetDatabaseWithCompletionHandler:[\s\S]*reject\(@"resetDatabase"[\s\S]*return;[\s\S]*packRequestQueue addObject:[\s\S]*resolve\(nil\)[\s\S]*\[storage reloadPacks\]/
);
for (const file of [
  "android/src/main/java/com/rnmapbox/rnmbx/modules/RNMBXModule.kt",
  "ios/RNMBX/RNMBXModule.swift",
]) {
  const module = readFileSync(resolve(rnRoot, file), "utf8");
  assert.match(module, /(?:fun|func) setConnected\(/);
  assert.match(module, /OfflineSwitch/);
}
assert.match(
  readFileSync(resolve(rnRoot, "ios/RNMBX/RNMBXModule.m"), "utf8"),
  /RCT_EXTERN_METHOD\(setConnected:/
);
const observer = nativeSection(
  mlOffline,
  "private fun setOfflineRegionObserver(",
  "private fun makeErrorPayload("
);
assert.match(observer, /region\.setObserver\(/);
assert.doesNotMatch(observer, /setDownloadState\(/);
const create = nativeSection(
  mlOffline,
  "override fun createPack(",
  "override fun invalidatePack("
);
assert.match(
  create,
  /setOfflineRegionObserver\(packId, offlineRegion\)[\s\S]*offlineRegion\.setDownloadState\(OfflineRegion\.STATE_ACTIVE\)/
);
const attach = nativeSection(
  mlOffline,
  "override fun setPackObserver(",
  "override fun invalidatePack("
);
assert.match(attach, /setOfflineRegionObserver\(id, region\)/);
assert.doesNotMatch(attach, /setDownloadState\(/);
const resume = nativeSection(
  mlOffline,
  "override fun resumePackDownload(",
  "override fun mergeOfflineRegions("
);
assert.match(resume, /setDownloadState\(OfflineRegion\.STATE_ACTIVE\)/);

// Delay the native write until the wrapper can confirm the same image owner and style.
const rnImageRoot = "android/src/main/java/com/rnmapbox/rnmbx";
const mlImageRoot = "android/src/main/java/org/maplibre/reactnative";
for (const [peerRoot, file, boundary] of [
  [
    rnRoot,
    "ios/RNMBX/RNMBXImages.swift",
    /attachment = UUID\(\)[\s\S]*map\.images\.removeAll[\s\S]*removeImages\(style:[\s\S]*loadedImages\.removeAll\(\)/,
  ],
  [
    rnRoot,
    "ios/RNMBX/RNMBXUtils.swift",
    /guard isCurrent\(\)[\s\S]*try style\.addImage/,
  ],
  [
    rnRoot,
    `${rnImageRoot}/components/images/RNMBXImages.kt`,
    /attachment == currentAttachment && mMap === map && map\.getStyle\(\) === style/,
  ],
  [
    rnRoot,
    `${rnImageRoot}/utils/DownloadMapImageTask.kt`,
    /if \(!isCurrent\(\)\) return@launch[\s\S]*style\.addBitmapImage/,
  ],
  [
    mlRoot,
    "ios/components/map-view/MLRNMapView.m",
    /\[_images removeObject:images\];\s*\[images removeFromMap\];\s*images\.map = nil;/,
  ],
  [
    mlRoot,
    "ios/components/images/MLRNImageLoader.m",
    /if \(isCurrent\(\)\) \[weakStyle setImage:img forName:imageName\]/,
  ],
  [
    mlRoot,
    `${mlImageRoot}/components/images/MLRNImages.kt`,
    /attachment == currentAttachment && map === mapInstance && mapInstance\.style === style/,
  ],
  [
    mlRoot,
    `${mlImageRoot}/utils/DownloadMapImageTask.java`,
    /if \(!mIsCurrent\.getAsBoolean\(\)\) return;[\s\S]*style\.addImage/,
  ],
]) {
  assert.match(readFileSync(join(peerRoot, file), "utf8"), boundary, file);
}

for (const [peerRoot, name, version] of [
  [rnRoot, "rnmapbox", "10.3.19"],
  [mlRoot, "maplibre-native", "11.5.1"],
]) {
  const installed = JSON.parse(
    readFileSync(join(peerRoot, "package.json"), "utf8")
  );
  assert.equal(installed.version, version, name);
  verifyPeerPatch(peerRoot, `${name}-${version}.patch`);
}
process.stdout.write(
  "PASS peer patches: clean application round trips, RNMapbox zero-zoom constructor execution from source and compiled JavaScript, and native source assertions for image cleanup/scale and offline download ownership." +
    "\n"
);
process.stdout.write(
  "SCOPE: mocked JavaScript execution and native source checks only; no native compilation, SDK rendering, or device/service acceptance." +
    "\n"
);
