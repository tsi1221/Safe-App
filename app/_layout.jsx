import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Appearance,
  DeviceEventEmitter,
  Platform,
  StatusBar,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "./supa/supabase-client"; // Ensure this path is correct

const COLORS = {
  primary: "#4a1861ff", // Fixed: Added #
  darkBg: "#0F172A",
  lightBg: "#F8FAFC",
  darkSurface: "#2a1e3bff",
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
  const router = useRouter();

  useEffect(() => {
    // 1. Theme Logic
    const loadTheme = async () => {
      try {
        const saved = await AsyncStorage.getItem("theme");
        const system = Appearance.getColorScheme() || "light";
        setTheme(saved || system);
      } catch (e) {
        setTheme("light");
      }
    };
    loadTheme();

    const themeListener = DeviceEventEmitter.addListener(
      "THEME_CHANGED",
      (newTheme) => setTheme(newTheme),
    );

    // 2. Forgot Password / Auth Recovery Logic
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "PASSWORD_RECOVERY") {
          // Ensure this route matches your file structure exactly
          router.push("screens/Login/reset-password");
        }
      },
    );

    // Clean up both listeners
    return () => {
      themeListener.remove();
      if (authListener) authListener.subscription.unsubscribe();
    };
  }, []);

  // Set isDark based on the actual theme state
  const isDark = theme === "dark";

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

          {/* New Reset Password Screen */}
          <Stack.Screen
            name="screens/Login/reset-password"
            options={{ title: "Reset Password", headerLeft: () => null }}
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
            name="screens/Settings/settings"
            options={{ title: "Settings" }}
          />
          <Stack.Screen
            name="screens/Login/ForgotPassword"
            options={{ title: "Forgot Password" }}
          />
        </Stack>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
