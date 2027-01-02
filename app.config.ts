import type { ExpoConfig } from "expo/config";

// DECISION NEEDED before first Play upload: android.package cannot change later.
const config: ExpoConfig = {
  name: "Da'wahTube Recorder",
  slug: "dawahtube-recorder",
  scheme: "dawahtube-recorder",
  version: "0.0.1",
  orientation: "portrait",
  userInterfaceStyle: "dark",
  icon: "./assets/icon.png",
  android: {
    package: "com.dawahtube.recorder",
    adaptiveIcon: {
      monochromeImage: "./assets/adaptive-icon-monochrome.png",
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#065F46",
    },
  },
  extra: {
    eas: { projectId: "9f0190ff-3054-475b-8d8d-6be1b4ded8f6" },
  },
  plugins: [
    "expo-router",
    [
      "expo-audio",
      {
        microphonePermission:
          "Da'wahTube Recorder needs the microphone to record lectures.",
        enableBackgroundRecording: true,
        enableBackgroundPlayback: false,
      },
    ],
    // "expo-status-bar",
    [
      "expo-sharing",
      {
        android: {
          enabled: true,
          singleShareMimeTypes: ["audio/*", "application/ogg"],
          multipleShareMimeTypes: ["audio/*"],
        },
      },
    ],
    [
      "expo-splash-screen",
      {
        image: "./assets/splash.png",
        resizeMode: "contain",
        imageWidth: 220,
        backgroundColor: "#0F172A",
      },
    ],
    "expo-sqlite",
    "expo-secure-store",
    "expo-asset",
  ],
};

export default config;
