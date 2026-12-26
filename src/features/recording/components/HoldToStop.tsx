import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "@/core/ui";

const hit = 48;

/** Stopping needs a deliberate press-and-hold so a pocket or a fumble never ends a lecture. */
export function HoldToStop({
  onStop,
  disabled,
}: {
  onStop: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Stop and save"
      accessibilityHint="Press and hold for one second to stop"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      delayLongPress={1000}
      onLongPress={onStop}
      style={[s.btn, disabled && { opacity: 0.4 }]}
    >
      <Text style={s.text}>Hold to stop and save</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  btn: {
    minHeight: hit + 8,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.rec,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { color: colors.text, fontSize: 17, fontWeight: "700" },
});
