import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";
import "react-native-url-polyfill/auto";

export const supabase = createClient(
  "https://yydyzzljffgqhjndzjfp.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl5ZHl6emxqZmZncWhqbmR6amZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg5ODg0MDMsImV4cCI6MjA4NDU2NDQwM30._II4OLKF2IUbHuTVC0k8CQDYijNGZL0lLGtkwlrohNE",
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

AppState.addEventListener("change", (state) => {
  if (state === "active") {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
