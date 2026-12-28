import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import {
  Body,
  Btn,
  Card,
  Muted,
  Notice,
  Screen,
  Title,
  colors,
} from "@/core/ui";
import { t } from "@/features/i18n/useT";
import { removePin, setPin, tryUnlock, usePin } from "./pinStore";

const LEN = 4;

function PinPad({
  title,
  error,
  onComplete,
}: {
  title: string;
  error: string | null;
  onComplete: (pin: string) => void;
}) {
  const [digits, setDigits] = useState("");
  const press = (d: string) => {
    const next = (digits + d).slice(0, LEN);
    if (next.length === LEN) {
      setDigits("");
      onComplete(next);
    } else {
      setDigits(next);
    }
  };
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "<"];
  return (
    <View style={{ gap: 16 }}>
      <Title>{title}</Title>
      <Text
        accessibilityLabel={`${digits.length} of ${LEN} digits entered`}
        style={s.dots}
      >
        {Array.from({ length: LEN }, (_, i) =>
          i < digits.length ? "●" : "○",
        ).join(" ")}
      </Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <View style={s.grid}>
        {keys.map((k, i) =>
          k === "" ? (
            <View key={i} style={s.key} />
          ) : (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={k === "<" ? "Delete" : k}
              onPress={() =>
                k === "<" ? setDigits((d) => d.slice(0, -1)) : press(k)
              }
              style={s.key}
            >
              <Text style={s.keyText}>{k === "<" ? "⌫" : k}</Text>
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

/** Shown instead of Settings while a PIN is set and the phone is locked. */
export function PinGate() {
  const [error, setError] = useState<string | null>(null);
  return (
    <Screen edges={["top", "bottom", "left", "right"]}>
      <PinPad
        title={t("pin.enter")}
        error={error}
        onComplete={(pin) => {
          tryUnlock(pin)
            .then((r) =>
              setError(
                r.result === "ok"
                  ? null
                  : r.result === "locked"
                    ? t("pin.locked", { seconds: Math.ceil(r.waitMs / 1000) })
                    : t("pin.wrong"),
              ),
            )
            .catch((e: unknown) =>
              setError(
                e instanceof Error ? e.message : "Could not check the PIN.",
              ),
            );
        }}
      />
    </Screen>
  );
}

/** Settings card: set, change or remove the PIN. Only reachable once Settings is unlocked. */
export function SecurityCard() {
  const { isSet } = usePin();
  const [mode, setMode] = useState<"idle" | "first" | "second">("idle");
  const [first, setFirst] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (mode !== "idle") {
    return (
      <Card>
        <PinPad
          title={mode === "first" ? t("pin.choose") : t("pin.again")}
          error={error}
          onComplete={(pin) => {
            if (mode === "first") {
              setFirst(pin);
              setError(null);
              setMode("second");
            } else if (pin !== first) {
              setError(t("pin.mismatch"));
              setMode("first");
            } else {
              setPin(pin)
                .then(() => setMode("idle"))
                .catch((e: unknown) =>
                  setError(
                    e instanceof Error ? e.message : "Could not save the PIN.",
                  ),
                );
            }
          }}
        />
        <Btn
          label="Cancel"
          kind="quiet"
          onPress={() => {
            setMode("idle");
            setError(null);
          }}
        />
      </Card>
    );
  }
  return (
    <Card>
      <Title>Settings PIN</Title>
      <Muted>{t("pin.explain")}</Muted>
      <Body>{isSet ? "A PIN is set." : "No PIN is set."}</Body>
      <Btn
        label={isSet ? "Change PIN" : "Set a PIN"}
        kind="quiet"
        onPress={() => {
          setError(null);
          setMode("first");
        }}
      />
      {isSet ? (
        <Btn
          label="Remove PIN"
          kind="quiet"
          onPress={() =>
            Alert.alert(
              "Remove the PIN?",
              "Anyone holding the phone will be able to open Settings.",
              [
                { text: "Keep it", style: "cancel" },
                {
                  text: "Remove",
                  style: "destructive",
                  onPress: () => void removePin(),
                },
              ],
            )
          }
        />
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  dots: {
    color: colors.text,
    fontSize: 32,
    textAlign: "center",
    letterSpacing: 6,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
  },
  key: {
    width: 88,
    height: 72,
    borderRadius: 14,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  keyText: { color: colors.text, fontSize: 28, fontWeight: "600" },
});
