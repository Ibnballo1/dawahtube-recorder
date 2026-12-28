import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/core/ui";
import { useRecordingLocked } from "@/features/recording/activity";

export default function TabsLayout() {
  // Android draws the app edge to edge: the phone's own navigation bar sits ON TOP of the
  // bottom of the screen. A fixed tab bar height hides the tabs behind it, so add the inset.
  const insets = useSafeAreaInsets();
  const locked = useRecordingLocked(); // pocket mode: nothing on screen may be tappable
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.bg },
        headerShown: !locked,
        tabBarStyle: locked
          ? { display: "none" }
          : {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
              height: 64 + insets.bottom,
              paddingBottom: insets.bottom,
            },
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 15, fontWeight: "600" },
        tabBarIconStyle: { display: "none" },
        tabBarItemStyle: { justifyContent: "center" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Record", tabBarAccessibilityLabel: "Record tab" }}
      />
      <Tabs.Screen
        name="library"
        options={{ title: "Library", tabBarAccessibilityLabel: "Library tab" }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarAccessibilityLabel: "Settings tab",
        }}
      />
    </Tabs>
  );
}
