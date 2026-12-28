import { useState } from "react";
import { useRouter } from "expo-router";
import * as Device from "expo-device";
import { Body, Btn, Card, Muted, Notice, Title } from "@/core/ui";
import { updateSettings, useSettings } from "@/features/settings/settings";
import { detectOem, guideFor } from "./oemGuide";
import {
  openBatterySettings,
  useBatteryOptimization,
} from "./useBatteryOptimization";

/** Settings card: the status, a button to the system screen, and the steps for this phone's brand. */
export function BatteryGuideCard() {
  const { optimizationEnabled, batterySaverOn } = useBatteryOptimization();
  const [open, setOpen] = useState(false);
  const guide = guideFor(detectOem(Device.brand, Device.manufacturer));

  return (
    <Card>
      <Title>Keep recording reliable</Title>
      {optimizationEnabled === true ? (
        <Notice tone="warn">
          Android may stop this app when the screen is off, which can end a long
          recording. Allow it to run in the background.
        </Notice>
      ) : optimizationEnabled === false ? (
        <Body>Battery optimization is off for this app. Good.</Body>
      ) : (
        <Muted>Checking this phone's battery settings...</Muted>
      )}
      {batterySaverOn === true ? (
        <Notice tone="warn">
          Battery saver is on. Turn it off while you record.
        </Notice>
      ) : null}
      <Btn
        label="Open battery settings"
        onPress={() => void openBatterySettings()}
      />
      <Btn
        label={open ? "Hide the steps" : `Show the steps for ${guide.title}`}
        kind="quiet"
        onPress={() => setOpen((v) => !v)}
      />
      {open ? (
        <>
          {guide.steps.map((s, i) => (
            <Body key={i}>
              {i + 1}. {s}
            </Body>
          ))}
          <Muted>{guide.note}</Muted>
        </>
      ) : null}
    </Card>
  );
}

/** A short reminder on the Record tab until the person fixes it or dismisses it. */
export function BatteryHint() {
  const router = useRouter();
  const { optimizationEnabled } = useBatteryOptimization();
  const { batteryHintDismissed } = useSettings();
  if (optimizationEnabled !== true || batteryHintDismissed) return null;
  return (
    <Card>
      <Title>One setting to change first</Title>
      <Body>
        This phone may stop recording when the screen is off. It takes a minute
        to fix.
      </Body>
      <Btn label="Show me how" onPress={() => router.push("/settings")} />
      <Btn
        label="Not now"
        kind="quiet"
        onPress={() => updateSettings({ batteryHintDismissed: true })}
      />
    </Card>
  );
}
