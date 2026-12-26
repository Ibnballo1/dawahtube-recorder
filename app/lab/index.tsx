import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { Body, Btn, Card, Muted, Screen, Title } from "@/core/ui";
import { getDeviceInfo, type DeviceInfo } from "@/lab/device";

export default function LabHome() {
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
            <Body>{info.brand} {info.model}, Android {info.androidVersion} (API {info.apiLevel})</Body>
            <Muted>RAM {info.ramMb ?? "?"} MB, free storage {info.freeDiskMb} MB, battery {info.batteryPct ?? "?"}%</Muted>
          </>
        ) : (
          <Muted>{err ?? "Reading device info..."}</Muted>
        )}
      </Card>
      <Btn label="Record takes" onPress={() => router.push("/lab/capture")} />
      <Btn label="Takes and crash recovery" kind="quiet" onPress={() => router.push("/lab/takes")} />
      <Btn label="Blind listening test" kind="quiet" onPress={() => router.push("/lab/blind")} />
    </Screen>
  );
}
