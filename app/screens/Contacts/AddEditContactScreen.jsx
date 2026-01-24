import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../supa/supabase-client";

const { width } = Dimensions.get("window");

export default function AddEditContactScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();

  const [initialContactData, setInitialContactData] = useState(null);
  const isEdit = !!params.contact;

  const [formData, setFormData] = useState({
    nickname: "",
    phone_number: "",
  });

  const [isPageReady, setIsPageReady] = useState(false); // For Skeleton
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState(null);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Start Skeleton Shimmer
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]),
    ).start();

    // Load Data
    if (params.contact && !initialContactData) {
      try {
        const parsedData = JSON.parse(params.contact);
        setInitialContactData(parsedData);
        setFormData({
          nickname: parsedData.nickname || "",
          phone_number: parsedData.phone_number || "",
        });
      } catch (error) {
        console.error("Error parsing contact data:", error);
      }
    }

    // Simulate short loading for skeleton effect
    setTimeout(() => {
      setIsPageReady(true);
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
      ]).start();
    }, 800);
  }, [params.contact]);

  const handleSave = async () => {
    Keyboard.dismiss();
    if (!formData.nickname.trim() || !formData.phone_number.trim()) {
      Alert.alert("Required", "Please fill in all fields to continue.");
      return;
    }

    setLoading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) {
        router.replace("/screens/Login/Login");
        return;
      }

      const payload = {
        nickname: formData.nickname.trim(),
        phone_number: formData.phone_number.trim(),
        user_id: user.id,
      };

      const { error } = isEdit
        ? await supabase
            .from("emergency_contact")
            .update(payload)
            .eq("id", initialContactData.id)
        : await supabase.from("emergency_contact").insert(payload);

      if (error) throw error;
      router.back();
    } catch (error) {
      Alert.alert("Error", "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const initials = formData.nickname
    ? formData.nickname
        .split(" ")
        .map((s) => s[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : null;

  // --- SKELETON COMPONENT ---
  if (!isPageReady) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.skeletonText} />
        </View>
        <View style={styles.scrollContent}>
          <Animated.View
            style={[styles.skeletonAvatar, { opacity: shimmerAnim }]}
          />
          <Animated.View
            style={[styles.skeletonCard, { opacity: shimmerAnim }]}
          >
            <View style={styles.skeletonLine} />
            <View style={styles.skeletonInput} />
            <View style={[styles.skeletonLine, { marginTop: 20 }]} />
            <View style={styles.skeletonInput} />
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>
            {isEdit ? "Update Contact" : "New Contact"}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        <Animated.ScrollView
          contentContainerStyle={styles.scrollContent}
          style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}
          showsVerticalScrollIndicator={false}
        >
          {/* Avatar Section: Dynamic Icon vs Initials */}
          <View style={styles.avatarSection}>
            <View style={styles.largeAvatar}>
              {initials ? (
                <Text style={styles.largeAvatarText}>{initials}</Text>
              ) : (
                <Ionicons
                  name="person"
                  size={45}
                  color="rgba(255,255,255,0.8)"
                />
              )}
            </View>
            <Text style={styles.avatarHint}>
              {formData.nickname || "Emergency Contact"}
            </Text>
          </View>

          {/* Form Card */}
          <View style={styles.card}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>DISPLAY NAME</Text>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === "nickname" && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons
                  name="person-outline"
                  size={20}
                  color={focusedField === "nickname" ? "#7A2CFF" : "#8E8E93"}
                />
                <TextInput
                  style={styles.textInput}
                  value={formData.nickname}
                  onFocus={() => setFocusedField("nickname")}
                  onBlur={() => setFocusedField(null)}
                  onChangeText={(text) =>
                    setFormData((p) => ({ ...p, nickname: text }))
                  }
                  placeholder="e.g. Mom"
                  placeholderTextColor="#C7C7CC"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>PHONE NUMBER</Text>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === "phone" && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons
                  name="call-outline"
                  size={20}
                  color={focusedField === "phone" ? "#7A2CFF" : "#8E8E93"}
                />
                <TextInput
                  style={styles.textInput}
                  value={formData.phone_number}
                  onFocus={() => setFocusedField("phone")}
                  onBlur={() => setFocusedField(null)}
                  onChangeText={(text) =>
                    setFormData((p) => ({ ...p, phone_number: text }))
                  }
                  placeholder="+251 ..."
                  keyboardType="phone-pad"
                  placeholderTextColor="#C7C7CC"
                />
              </View>
            </View>
          </View>
        </Animated.ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.saveButton, loading && { opacity: 0.7 }]}
            onPress={handleSave}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <>
                <Text style={styles.saveButtonText}>
                  {isEdit ? "Update Contact" : "Add to Emergency List"}
                </Text>
                <Ionicons name="checkmark-circle" size={22} color="#FFF" />
              </>
            )}
          </TouchableOpacity>
        </View>
        <View style={{ paddingTop: 120 }}></View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8F9FE" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 15,
    backgroundColor: "#FFF",
  },
  headerTitle: { fontSize: 18, fontWeight: "800", color: "#1A1A1A" },
  backButton: { padding: 4 },
  scrollContent: { padding: 24 },
  avatarSection: { alignItems: "center", marginBottom: 32 },
  largeAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#7A2CFF",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#7A2CFF",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 10,
  },
  largeAvatarText: { fontSize: 36, fontWeight: "bold", color: "#FFFFFF" },
  avatarHint: {
    marginTop: 14,
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1A1A",
  },
  card: {
    backgroundColor: "#FFF",
    borderRadius: 28,
    padding: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 3,
  },
  inputGroup: { marginBottom: 24 },
  inputLabel: {
    fontSize: 11,
    fontWeight: "900",
    color: "#8E8E93",
    marginBottom: 10,
    letterSpacing: 1.5,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F2F2F7",
    borderRadius: 18,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  inputWrapperFocused: { borderColor: "#7A2CFF", backgroundColor: "#FFF" },
  textInput: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: "600",
    color: "#1A1A1A",
  },
  footer: {
    padding: 24,
    
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
    borderRadius: 22,
    backgroundColor: "#7A2CFF",
    gap: 12,
  },
  saveButtonText: { fontSize: 17, fontWeight: "800", color: "#FFFFFF" },

  // --- SKELETON STYLES ---
  skeletonText: {
    width: 120,
    height: 20,
    backgroundColor: "#E1E1E1",
    borderRadius: 10,
  },
  skeletonAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#E1E1E1",
    alignSelf: "center",
    marginBottom: 40,
  },
  skeletonCard: {
    height: 250,
    backgroundColor: "#FFF",
    borderRadius: 28,
    padding: 24,
  },
  skeletonLine: {
    width: 80,
    height: 12,
    backgroundColor: "#E1E1E1",
    borderRadius: 6,
    marginBottom: 15,
  },
  skeletonInput: {
    width: "100%",
    height: 50,
    backgroundColor: "#F2F2F7",
    borderRadius: 18,
  },
});
