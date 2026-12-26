import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "@/core/ui";

/** Pocket mode: swallows every touch. Unlocking needs a two-second hold. */
export function LockOverlay({ onUnlock }: { onUnlock: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Screen locked while recording. Press and hold for two seconds to unlock."
      delayLongPress={2000}
      onLongPress={onUnlock}
      style={[StyleSheet.absoluteFill, s.overlay]}
    >
      <Text style={s.big}>Locked</Text>
      <Text style={s.small}>
        Recording continues. Hold for 2 seconds to unlock.
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  overlay: {
    backgroundColor: "rgba(15,23,42,0.97)",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 24,
  },
  big: { color: colors.text, fontSize: 28, fontWeight: "800" },
  small: { color: colors.muted, fontSize: 15, textAlign: "center" },
});
