import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { Body, Btn, Card, Muted, Screen, Title } from "@/lab/ui";
import { getDeviceInfo, type DeviceInfo } from "@/lab/device";

export default function Home() {
  const router = useRouter();
  const [info, setInfo] = useState<DeviceInfo | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    getDeviceInfo().then(setInfo).catch((e: unknown) => setErr(String(e)));
  }, []);

  return (
    <Screen>
      <Card>
        <Title>This phone</Title>
        {info ? (
          <>
            <Body>
              {info.brand} {info.model}, Android {info.androidVersion} (API {info.apiLevel})
            </Body>
            <Muted>
              RAM {info.ramMb ?? "?"} MB, free storage {info.freeDiskMb} MB, battery {info.batteryPct ?? "?"}%
            </Muted>
          </>
        ) : (
          <Muted>{err ?? "Reading device info..."}</Muted>
        )}
      </Card>
      <Card>
        <Title>Protocol</Title>
        <Body>1. Same reference clip, same speaker, same distance, for every take.</Body>
        <Body>2. Record a take per preset in one scenario (language + setup).</Body>
        <Body>3. Check the real bitrate and sample rate each take reports.</Body>
        <Body>4. Run the blind test and export the results.</Body>
      </Card>
      <Btn label="Record takes" onPress={() => router.push("/capture")} />
      <Btn label="Takes and crash recovery" kind="quiet" onPress={() => router.push("/takes")} />
      <Btn label="Blind listening test" kind="quiet" onPress={() => router.push("/blind")} />
    </Screen>
  );
}
