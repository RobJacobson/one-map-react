import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import process from "node:process";

import { getKotlinRunner } from "./kotlin-regression.ts";

const libraryRequire = createRequire(
  resolve(import.meta.dirname, "../../packages/one-map-react/package.json")
);
const peer = resolve(
  process.argv[2] ??
    dirname(libraryRequire.resolve("@rnmapbox/maps/package.json"))
);
const android = "android/src/main/java/com/rnmapbox/rnmbx";

const testAndroid = (temporary: string) => {
  const run = getKotlinRunner();
  if (!run) {
    return;
  }
  const directory = join(android, "components/annotation");
  const selection = methods(
    readPeer(join(directory, "RNMBXPointAnnotationCoordinator.kt")),
    "fun onAnnotationClick(pointAnnotation:",
    "fun remove("
  );
  const main = join(temporary, "MarkerSelection.kt");
  writeFileSync(
    main,
    `
val events = mutableListOf<String>()
class RNMBXPointAnnotation(val id: String) {
    fun doSelect(shouldSendEvent: Boolean) { if (shouldSendEvent) events.add("select $id") }
    fun doDeselect(deselectedByTap: Boolean = false) { events.add("deselect $id $deselectedByTap") }
}
class PointAnnotation(val annotation: RNMBXPointAnnotation)
class Coordinator {
    var selected: RNMBXPointAnnotation? = null
    var annotationClicked = false
    fun lookupForClick(point: PointAnnotation) = point.annotation
    ${selection}
}
fun main() {
    val manager = Coordinator()
    val a = RNMBXPointAnnotation("A")
    val b = RNMBXPointAnnotation("B")
    manager.onAnnotationClick(PointAnnotation(a))
    manager.onAnnotationClick(PointAnnotation(a))
    check(manager.selected == null)
    manager.onAnnotationClick(PointAnnotation(a))
    manager.onAnnotationClick(PointAnnotation(b))
    check(manager.deselectSelectedAnnotation())
    manager.selectAnnotation(a)
    manager.deselectAnnotation(a)
    check(events == listOf(${expectedEvents})) { "Unexpected marker selection events: $events" }
    println("PASS RNMapbox Android marker selection")
}
`
  );
  run([main], join(temporary, "marker-selection.jar"));

  const annotation = readPeer(join(directory, "RNMBXPointAnnotation.kt"));
  assert.match(
    annotation,
    /makeEvent\(false, deselectedByTap = deselectedByTap\)/
  );
  assert.match(
    annotation,
    /PointAnnotationClickEvent\([^\n]*, type, deselectedByTap\)/
  );
  const event = readPeer(
    join(android, "events/PointAnnotationClickEvent.java")
  );
  assert.match(event, /mDeselectedByTap = deselectedByTap;/);
  assert.match(
    event,
    /if \(mDeselectedByTap\) \{\s*properties\.putBoolean\("deselectedByTap", true\);\s*\}\s*return GeoJSONUtils\.toPointFeature\(mTouchedLatLng, properties\)/
  );
};

const testIos = (temporary: string) => {
  if (process.platform !== "darwin") {
    process.stdout.write(
      "SKIP RNMapbox marker selection: requires macOS Swift." + "\n"
    );
    return;
  }
  const selection = methods(
    readPeer("ios/RNMBX/RNMBXMapView.swift"),
    "func selected(pointAnnotation:",
    "func lookup("
  );
  const main = join(temporary, "MarkerSelection.swift");
  writeFileSync(
    main,
    String.raw`
import Foundation
var events = [String]()
class RNMBXPointAnnotation: NSObject {
  let id: String
  init(_ id: String) { self.id = id }
  func doSelect() { events.append("select \(id)") }
  func doDeselect(deselectAnnotationOnMapTap: Bool = false, deselectedByTap: Bool = false) {
    events.append("deselect \(id) \(deselectedByTap)")
  }
}
class Manager {
  weak var selected: RNMBXPointAnnotation?
  ${selection}
}
let manager = Manager()
let a = RNMBXPointAnnotation("A")
let b = RNMBXPointAnnotation("B")
manager.onAnnotationClick(pointAnnotation: a)
manager.onAnnotationClick(pointAnnotation: a)
precondition(manager.selected == nil)
manager.onAnnotationClick(pointAnnotation: a)
manager.onAnnotationClick(pointAnnotation: b)
precondition(manager.deselectCurrentlySelected(deselectAnnotationOnTap: true))
manager.selected(pointAnnotation: a)
manager.unselected(pointAnnotation: a)
precondition(events == [${expectedEvents}], "Unexpected marker selection events: \(events)")
print("PASS RNMapbox iOS marker selection")
`
  );
  const result = spawnSync("swift", [main], {
    encoding: "utf8",
    timeout: 60_000,
  });
  if (result.error) {
    throw result.error;
  }
  assert.equal(result.status, 0, result.stdout + result.stderr);
  process.stdout.write(result.stdout);

  const annotation = readPeer("ios/RNMBX/RNMBXPointAnnotation.swift");
  assert.match(
    annotation,
    /makeEvent\(isSelect: false, [^\n]*deselectedByTap: deselectedByTap\)/
  );
  assert.match(
    annotation,
    /if deselectedByTap \{\s*properties\["deselectedByTap"\] = true\s*\}\s*geojson\.properties = properties/
  );
};

const readPeer = (file: string) => readFileSync(join(peer, file), "utf8");

const methods = (source: string, first: string, next: string) => {
  const start = source.indexOf(first);
  assert.notEqual(start, -1, `Missing peer method ${first}`);
  const end = source.indexOf(next, start + first.length);
  assert.notEqual(end, -1, `Missing following peer method ${next}`);
  return source.slice(start, end);
};

const expectedEvents = [
  '"select A"',
  '"deselect A true"',
  '"select A"',
  '"deselect A false"',
  '"select B"',
  '"deselect B false"',
  '"select A"',
  '"deselect A false"',
].join(", ");

const temporary = mkdtempSync(join(tmpdir(), "one-map-rnmapbox-marker-"));
try {
  testAndroid(temporary);
  testIos(temporary);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
