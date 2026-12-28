import { useRouter } from "expo-router";
import { Body, Btn, Card, Muted, Screen, Title } from "@/core/ui";
import { t } from "@/features/i18n/useT";
import { updateSettings } from "@/features/settings/settings";

const TIPS = ["placement", "noise", "mic", "battery", "check"] as const;

export default function Welcome() {
  const router = useRouter();
  const finish = () => updateSettings({ onboardingDone: true });
  return (
    <Screen edges={["top", "bottom", "left", "right"]}>
      <Title>{t("welcome.title")}</Title>
      <Muted>{t("welcome.intro")}</Muted>
      {TIPS.map((k, i) => (
        <Card key={k}>
          <Title>{`${i + 1}. ${t(`tip.${k}.title` as const)}`}</Title>
          <Body>{t(`tip.${k}.body` as const)}</Body>
        </Card>
      ))}
      <Btn
        label={t("welcome.soundCheck")}
        kind="quiet"
        onPress={() => router.push("/sound-check")}
      />
      <Btn label={t("welcome.start")} onPress={finish} />
    </Screen>
  );
}
