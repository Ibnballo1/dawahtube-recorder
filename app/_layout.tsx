import { Stack } from "expo-router";
import { colors } from "@/lab/ui";

export default function RootLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
        statusBarStyle: "light",
      }}
    >
      <Stack.Screen name="index" options={{ title: "Codec lab" }} />
      <Stack.Screen name="capture" options={{ title: "Record takes" }} />
      <Stack.Screen name="takes" options={{ title: "Takes and recovery" }} />
      <Stack.Screen name="blind" options={{ title: "Blind listening" }} />
    </Stack>
  );
}
