import assert from "node:assert/strict";
import {
  copyFileSync,
  existsSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/** Installs the version-specific repair shipped by the candidate, then verifies every patched file. */
export const installConsumerPatch = (consumer, peer, run) => {
  const initialPeerRoot = resolvePeerRoot(consumer, peer);
  const { name, version } = JSON.parse(
    readFileSync(join(initialPeerRoot, "package.json"), "utf8")
  );
  assert.equal(name, peer);
  const filename = {
    "@rnmapbox/maps@10.3.19": "rnmapbox-10.3.19.patch",
    "@maplibre/maplibre-react-native@11.5.1": "maplibre-native-11.5.1.patch",
    "@vis.gl/react-mapbox@8.1.3": "react-mapbox-8.1.3.patch",
    "@vis.gl/react-maplibre@8.1.3": "react-maplibre-8.1.3.patch",
  }[`${peer}@${version}`];
  const web = peer.startsWith("@vis.gl/");
  if (!filename) {
    assert(web, `No audited repair for ${peer}@${version}`);
    return { files: [], peerRoot: initialPeerRoot };
  }
  const shipped = join(
    consumer,
    "node_modules/one-map-react/patches",
    filename
  );
  const patch = readFileSync(shipped, "utf8");
  copyFileSync(shipped, join(consumer, filename));
  const manifestPath = join(consumer, "package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.patchedDependencies = {
    ...manifest.patchedDependencies,
    [`${peer}@${version}`]: `./${filename}`,
  };
  writeFileSync(manifestPath, JSON.stringify(manifest));
  run("bun", ["install", "--force"], consumer);
  assert.equal(readFileSync(join(consumer, filename), "utf8"), patch);
  const peerRoot = resolvePeerRoot(consumer, peer);
  run("git", ["apply", "--reverse", "--check", shipped], peerRoot);
  const files = [...patch.matchAll(/^diff --git a\/.* b\/(.+)$/gm)].map(
    (match) => match[1]
  );
  if (web) {
    assert.deepEqual(files, ["dist/components/map.d.ts"]);
  } else {
    for (const directory of ["src", "lib", "ios", "android"]) {
      assert(
        files.some((file) => file.startsWith(`${directory}/`)),
        `Missing ${directory} repair`
      );
    }
  }
  process.stdout.write(
    `PATCH ${peer}@${version}: candidate ${filename}, ${files.length} repaired files verified` +
      "\n"
  );
  return { files, peerRoot };
};

/** Resolves the selected wrapper through react-map-gl when it is transitive. */
const resolvePeerRoot = (consumer, peer) => {
  const modules = join(consumer, "node_modules");
  if (!peer.startsWith("@vis.gl/")) {
    return join(modules, peer);
  }

  const wrapperRoot = realpathSync(join(modules, "react-map-gl"));
  const resolvePeer = createRequire(join(wrapperRoot, "package.json"));
  let directory = dirname(resolvePeer.resolve(peer));
  while (directory !== dirname(directory)) {
    const manifest = join(directory, "package.json");
    if (existsSync(manifest)) {
      const { name } = JSON.parse(readFileSync(manifest, "utf8"));
      if (name === peer) {
        return directory;
      }
    }
    directory = dirname(directory);
  }
  throw new Error(`Could not locate package.json for ${peer}`);
};
