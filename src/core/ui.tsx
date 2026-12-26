import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, hit, radius, space } from "./theme";

export { colors };

export function Screen({ children, edges = ["bottom", "left", "right"] }: { children: ReactNode; edges?: ("top" | "bottom" | "left" | "right")[] }) {
  return (
    <SafeAreaView style={s.screen} edges={edges}>
      <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export const Title = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" style={s.title}>{children}</Text>;
export const Body = ({ children }: { children: ReactNode }) => <Text style={s.body}>{children}</Text>;
export const Muted = ({ children }: { children: ReactNode }) => <Text style={s.muted}>{children}</Text>;
export const Row = ({ children }: { children: ReactNode }) => <View style={s.row}>{children}</View>;

interface BtnProps {
  label: string;
  onPress: () => void;
  kind?: "primary" | "danger" | "quiet";
  disabled?: boolean;
}
export function Btn({ label, onPress, kind = "primary", disabled = false }: BtnProps) {
  const bg = kind === "danger" ? colors.rec : kind === "quiet" ? colors.bg : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[s.btn, { backgroundColor: bg, opacity: disabled ? 0.4 : 1 }]}
    >
      <Text style={s.btnText}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[s.chip, active && { backgroundColor: colors.primary, borderColor: colors.gold }]}
    >
      <Text style={{ color: colors.text, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function TextField({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.muted}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} style={s.input} {...props} />
    </View>
  );
}

export function Notice({ tone, children }: { tone: "info" | "warn" | "error"; children: ReactNode }) {
  const bg = tone === "error" ? colors.rec : tone === "warn" ? colors.warn : colors.card;
  return (
    <View accessibilityRole="alert" style={[s.notice, { backgroundColor: bg }]}>
      <Text style={s.body}>{children}</Text>
    </View>
  );
}

/** Full-screen message with one optional action. Used for blocking states. */
export function FullMessage({ title, body, actionLabel, onAction }: { title: string; body: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <SafeAreaView style={[s.screen, { justifyContent: "center", padding: space.xl, gap: space.lg }]}>
      <Title>{title}</Title>
      <Body>{body}</Body>
      {actionLabel && onAction ? <Btn label={actionLabel} onPress={onAction} /> : null}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: space.lg, gap: space.md },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: space.sm },
  title: { color: colors.text, fontSize: 18, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  btn: { minHeight: hit, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: space.lg, borderWidth: 1, borderColor: colors.border },
  btnText: { color: colors.text, fontSize: 16, fontWeight: "600" },
  chip: { minHeight: 44, paddingHorizontal: space.md, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  input: { minHeight: hit, borderRadius: 10, borderWidth: 1, borderColor: colors.border, color: colors.text, paddingHorizontal: space.md, fontSize: 16 },
  notice: { borderRadius: radius.md, padding: space.md },
});
