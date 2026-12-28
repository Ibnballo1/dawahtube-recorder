import * as Haptics from "expo-haptics";
import { getSettings } from "@/features/settings/settings";

// A vibration that fails is harmless, so failures are ignored on purpose. Turned off in Settings if unwanted.
const run = (f: () => Promise<void>): void => {
  if (getSettings().haptics) f().catch(() => undefined);
};

export const hapticTap = (): void =>
  run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
export const hapticLight = (): void =>
  run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
export const hapticSuccess = (): void =>
  run(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  );
export const hapticWarning = (): void =>
  run(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  );
export const hapticError = (): void =>
  run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
