// Pure. Cheap Android phones (and several big brands) stop background apps to save battery, which can
// end a long recording with the screen off. The fix is a few settings the user must change by hand.
// Menu names differ between phone models and Android versions, so every guide says so.

export type OemId =
  | "transsion"
  | "samsung"
  | "xiaomi"
  | "huawei"
  | "oppo"
  | "vivo"
  | "oneplus"
  | "other";

export function detectOem(
  brand: string | null,
  manufacturer: string | null,
): OemId {
  const s = `${brand ?? ""} ${manufacturer ?? ""}`.toLowerCase();
  if (/tecno|infinix|itel|transsion/.test(s)) return "transsion";
  if (/samsung/.test(s)) return "samsung";
  if (/xiaomi|redmi|poco/.test(s)) return "xiaomi";
  if (/huawei|honor/.test(s)) return "huawei";
  if (/oppo|realme/.test(s)) return "oppo";
  if (/vivo|iqoo/.test(s)) return "vivo";
  if (/oneplus/.test(s)) return "oneplus";
  return "other";
}

export interface Guide {
  oem: OemId;
  title: string;
  steps: string[];
}

const COMMON_LAST =
  "Keep the phone's battery saver / power saving mode off while you record.";
const NAMES_VARY =
  "Menu names differ between phones and Android versions. If you cannot find an item, use the search box in Settings.";

const STEPS: Record<OemId, { title: string; steps: string[] }> = {
  transsion: {
    title: "Tecno, Infinix and itel phones",
    steps: [
      "Open Settings, then Apps, then Da'wahTube Recorder, then Battery (or Battery usage). Choose No restrictions / Unrestricted.",
      "Open the Phone Master app (or Settings, then Battery) and find Autostart / Auto-launch. Turn it on for Da'wahTube Recorder.",
      "In Phone Master or Settings, then Battery, find Background app management (or App battery management). Set Da'wahTube Recorder to Allow background activity / Don't optimize.",
      "Open the recent apps screen, press and hold the Da'wahTube Recorder card, and choose Lock, so cleaning tools do not close it.",
      COMMON_LAST,
    ],
  },
  samsung: {
    title: "Samsung phones",
    steps: [
      "Open Settings, then Apps, then Da'wahTube Recorder, then Battery. Choose Unrestricted.",
      "Open Settings, then Battery, then Background usage limits. Make sure Da'wahTube Recorder is not in Sleeping apps or Deep sleeping apps, and add it to Never sleeping apps.",
      COMMON_LAST,
    ],
  },
  xiaomi: {
    title: "Xiaomi, Redmi and POCO phones",
    steps: [
      "Open Settings, then Apps, then Manage apps, then Da'wahTube Recorder. Turn Autostart on.",
      "In the same screen, open Battery saver and choose No restrictions.",
      "Open the recent apps screen and lock the Da'wahTube Recorder card (press and hold, then the lock icon).",
      COMMON_LAST,
    ],
  },
  huawei: {
    title: "Huawei and Honor phones",
    steps: [
      "Open Settings, then Battery, then App launch. Find Da'wahTube Recorder and switch to Manage manually.",
      "Turn on Auto-launch, Secondary launch and Run in background.",
      COMMON_LAST,
    ],
  },
  oppo: {
    title: "OPPO and realme phones",
    steps: [
      "Open Settings, then Apps, then Da'wahTube Recorder, then Battery usage. Allow background activity and turn on Auto-launch (Startup manager).",
      "Open Settings, then Battery, and set Da'wahTube Recorder to Don't optimize.",
      "Lock the app card in the recent apps screen.",
      COMMON_LAST,
    ],
  },
  vivo: {
    title: "vivo phones",
    steps: [
      "Open Settings, then Battery, then Background power consumption management. Set Da'wahTube Recorder to Allow high background power consumption.",
      "Turn on Autostart for Da'wahTube Recorder (in Settings, then Apps, or iManager).",
      COMMON_LAST,
    ],
  },
  oneplus: {
    title: "OnePlus phones",
    steps: [
      "Open Settings, then Battery, then Battery optimization. Set Da'wahTube Recorder to Don't optimize.",
      "Turn on Allow background activity and Auto-launch for the app, and lock its card in the recent apps screen.",
      COMMON_LAST,
    ],
  },
  other: {
    title: "Your phone",
    steps: [
      "Open Settings, then Apps, then Da'wahTube Recorder, then Battery. Choose Unrestricted / Don't optimize.",
      "If your phone has Autostart or Background activity settings, allow them for Da'wahTube Recorder.",
      "Lock the app card in the recent apps screen if your phone allows it.",
      COMMON_LAST,
    ],
  },
};

export function guideFor(oem: OemId): Guide & { note: string } {
  return { oem, ...STEPS[oem], note: NAMES_VARY };
}
