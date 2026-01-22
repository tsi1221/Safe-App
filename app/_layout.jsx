import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import {
  Appearance,
  DeviceEventEmitter,
  Platform,
  StatusBar,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

const COLORS = {
  primary: "A729E3",
  darkBg: "#0F172A",
  lightBg: "#F8FAFC",
  darkSurface: "#1E293B",
  lightSurface: "#FFFFFF",
  textDark: "#F8FAFC",
  textLight: "#0F172A",
};

global.setAppTheme = async (newTheme) => {
  try {
    await AsyncStorage.setItem("theme", newTheme);

    DeviceEventEmitter.emit("THEME_CHANGED", newTheme);
  } catch (error) {
    console.error("Failed to save theme", error);
  }
};

export default function RootLayout() {
  const [theme, setTheme] = useState("light");

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const saved = await AsyncStorage.getItem("theme");
        const system = Appearance.getColorScheme() || "light";
        const finalTheme = saved || system;
        setTheme(finalTheme);
      } catch (e) {
        setTheme("light");
      }
    };
    loadTheme();

    const listener = DeviceEventEmitter.addListener(
      "THEME_CHANGED",
      (newTheme) => {
        setTheme(newTheme);
      },
    );

    return () => listener.remove();
  }, []);

  const isDark = false;

  useEffect(() => {
    StatusBar.setBarStyle(isDark ? "light-content" : "dark-content", true);

    if (Platform.OS === "android") {
      StatusBar.setBackgroundColor("transparent", true);
      StatusBar.setTranslucent(true);
    }
  }, [isDark]);

  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: isDark ? COLORS.darkBg : COLORS.lightBg,
        }}
        edges={["top", "left", "right"]}
      >
        {/* Controlled by useEffect above */}
        <StatusBar
          barStyle={isDark ? "light-content" : "dark-content"}
          backgroundColor="transparent"
          translucent
        />

        <Stack
          screenOptions={{
            headerStyle: {
              backgroundColor: isDark
                ? COLORS.darkSurface
                : COLORS.lightSurface,
            },
            headerTitleStyle: {
              fontWeight: "bold",
              fontSize: 18,
              color: isDark ? COLORS.textDark : COLORS.primary,
            },
            headerTintColor: isDark ? "#FFF" : COLORS.primary,
            headerShadowVisible: false,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="screens/Account/account"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="screens/Login/Login"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="screens/welcome/welcome"
            options={{ headerShown: false }}
          />

          <Stack.Screen
            name="screens/Contacts/contacts"
            options={{ title: "Emergency Contacts" }}
          />
          <Stack.Screen
            name="screens/Contacts/AddEditContactScreen"
            options={{ title: "Contact Management" }}
          />
          <Stack.Screen
            name="screens/Conditions/conditions"
            options={{ title: "Conditions" }}
          />
          <Stack.Screen
            name="screens/Forum/forum"
            options={{ title: "Forum" }}
          />
          <Stack.Screen
            name="screens/ViewIncident/viewIncident"
            options={{ title: "View Incident" }}
          />
          <Stack.Screen
            name="screens/ReportIncident/reportIncident"
            options={{ title: "Report Incident" }}
          />

          <Stack.Screen
            name="screens/Exams/exams"
            options={{ title: "Exams" }}
          />
          <Stack.Screen
            name="screens/Questions/Exam"
            options={{ title: "Exam" }}
          />
          <Stack.Screen
            name="screens/Questions/Exercise"
            options={{ title: "Practice" }}
          />
          <Stack.Screen
            name="privacy/index"
            options={{ title: "Privacy Policy" }}
          />
          <Stack.Screen
            name="screens/Settings/settings"
            options={{ title: "Settings" }}
          />
        </Stack>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
