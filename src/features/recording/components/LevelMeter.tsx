import { StyleSheet, View } from "react-native";
import { colors } from "@/core/ui";

const pct = (db: number | null): number =>
  Math.max(0, Math.min(1, ((db ?? -60) + 60) / 60));

export function LevelMeter({
  db,
  clipping,
}: {
  db: number | null;
  clipping: boolean;
}) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Input level"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct(db) * 100) }}
      style={s.bg}
    >
      <View
        style={[
          s.fill,
          {
            width: `${pct(db) * 100}%`,
            backgroundColor: clipping ? colors.rec : colors.gold,
          },
        ]}
      />
    </View>
  );
}

const s = StyleSheet.create({
  bg: {
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.card,
    overflow: "hidden",
  },
  fill: { height: 18 },
});
