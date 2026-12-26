import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/core/ui";

export type Tone = "good" | "info" | "warn" | "bad" | "muted";
const BG: Record<Tone, string> = {
  good: colors.primary,
  info: colors.border,
  warn: colors.warn,
  bad: colors.rec,
  muted: colors.card,
};

export function StatusChip({ label, tone }: { label: string; tone: Tone }) {
  return (
    <View
      accessible
      accessibilityLabel={`Status: ${label}`}
      style={[s.chip, { backgroundColor: BG[tone] }]}
    >
      <Text style={s.text}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  text: { color: colors.text, fontSize: 13, fontWeight: "700" },
});
