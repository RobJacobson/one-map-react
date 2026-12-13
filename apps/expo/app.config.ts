import { existsSync } from "node:fs";
import path from "node:path";

import type { ExpoConfig } from "expo/config";

for (const filename of [".env.local", ".env"]) {
  const envFile = path.resolve(__dirname, "../..", filename);
  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
}
const legacyToken: unknown = process.env.MAPBOX_ACCESS_TOKEN;
if (
  process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN === undefined &&
  typeof legacyToken === "string"
) {
  process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN = legacyToken;
}
const configuredToken: unknown = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
const token =
  typeof configuredToken === "string" ? configuredToken.trim() : undefined;
if (token && !token.startsWith("pk.")) {
  throw new Error("Configure a public Mapbox token beginning with pk.");
}

/** Regenerates the same dual-backend native configuration from a clean checkout. */
const config: ExpoConfig = {
  name: "One Map",
  slug: "one-map-example",
  scheme: "one-map-example",
  version: "1.0.0",
  ios: {
    bundleIdentifier: "com.onemap.example",
    supportsTablet: true,
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        "Exercise foreground map location in the development examples.",
    },
  },
  android: {
    package: "com.onemap.example",
    permissions: [
      "ACCESS_FINE_LOCATION",
      "ACCESS_COARSE_LOCATION",
      "ACCESS_LOCAL_NETWORK",
    ],
  },
  web: { bundler: "metro", name: "One Map" },
  plugins: [
    ["expo-build-properties", { ios: { enableSceneSupport: true } }],
    ["@rnmapbox/maps", { RNMapboxMapsVersion: "11.33.0" }],
    [
      "@maplibre/maplibre-react-native",
      {
        ios: { nativeVersion: "6.31.0" },
        android: { nativeVersion: "13.6.1" },
      },
    ],
  ],
};

export default config;
