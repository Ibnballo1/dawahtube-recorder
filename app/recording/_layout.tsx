import { Stack } from "expo-router";
import { colors } from "@/core/ui";

export default function RecordingLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
        statusBarStyle: "light",
      }}
    >
      <Stack.Screen name="[id]" options={{ title: "Recording" }} />
    </Stack>
  );
}
