import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Keyboard,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../supa/supabase-client";

// --- THEME CONFIG ---
const THEME = {
  primary: "#7A2CFF", // Main purple
  primaryLight: "#9A5CFF", // Lighter purple
  primaryDark: "#7A2CFF", // Darker purple
  white: "#FFFFFF",
  lightBg: "#F8F5FF", // Light purple background
  textDark: "#121212",
  textLight: "#666666",
  googleRed: "#DB4437",
  googleBlue: "#7A2CFF",
  success: "#4CAF50",
  error: "#FF5252",
  warning: "#FFC107",
};

const { width, height } = Dimensions.get("window");

const Login = () => {
  const router = useRouter();

  // State
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [secureTextEntry, setSecureTextEntry] = useState(true);

  // Alert State
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [alertConfig, setAlertConfig] = useState({
    title: "",
    message: "",
    type: "error",
  });

  // Animations
  const slideUpAnim = useRef(new Animated.Value(50)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const logoScaleAnim = useRef(new Animated.Value(0.5)).current;
  const alertModalFadeAnim = useRef(new Animated.Value(0)).current;

  // --- Animation Logic ---
  useEffect(() => {
    // 1. Entry Animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideUpAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.spring(logoScaleAnim, {
        toValue: 1,
        friction: 3,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // --- Alert Logic ---
  const showAlert = (title, message, type = "error") => {
    setAlertConfig({ title, message, type });
    setShowAlertModal(true);
    Animated.timing(alertModalFadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  };

  const closeAlert = () => {
    Animated.timing(alertModalFadeAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setShowAlertModal(false));
  };

  // --- Google Login Handler ---
  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: "yourapp://auth-callback", // Update with your app's scheme
        },
      });

      if (error) throw error;

      // Note: OAuth flow will redirect to your app with session
      // You'll need to handle the callback in your app root
    } catch (error) {
      console.error("Google login error:", error);
      showAlert(
        "Google Login Failed",
        "Unable to sign in with Google. Please try again.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  // --- Handlers ---
  const handleHelp = async () => {
    const supportUrl = "https://tila.com/support";
    try {
      const supported = await Linking.canOpenURL(supportUrl);
      if (supported) {
        await Linking.openURL(supportUrl);
      } else {
        showAlert(
          "Cannot Open Link",
          "Please contact support at support@tila.com",
          "error",
        );
      }
    } catch (error) {
      showAlert("Error", "Could not open help link.", "error");
    }
  };

  const handleLogin = async () => {
    Keyboard.dismiss();
    if (!email || !password) {
      showAlert(
        "Missing Info",
        "Please enter both email and password.",
        "warning",
      );
      return;
    }

    setLoading(true);
    try {
      const { data: authData, error: authError } =
        await supabase.auth.signInWithPassword({
          email: email.toLowerCase().trim(),
          password,
        });

      if (authError) throw authError;
      if (!authData.user) throw new Error("Authentication failed");

      await AsyncStorage.setItem("user_email", email.toLowerCase().trim());

      // Navigate on success
      router.replace("../../(tabs)");
      setEmail("");
      setPassword("");
    } catch (error) {
      console.error("Login error:", error);
      let msg = error.message;
      if (msg.includes("Invalid login credentials"))
        msg = "Invalid email or password";
      if (msg.includes("Email not confirmed"))
        msg = "Please verify your email address before logging in.";
      showAlert("Login Failed", msg, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={THEME.lightBg}
        translucent
      />

      {/* --- BACKGROUND DECORATION --- */}
      <View style={styles.backgroundContainer}>
        <View style={[styles.floatingCircle, styles.circle1]} />
        <View style={[styles.floatingCircle, styles.circle2]} />
        <View style={[styles.floatingCircle, styles.circle3]} />
      </View>

      {/* --- HEADER SECTION --- */}
      <View style={styles.header}>
        <Animated.View
          style={{
            opacity: fadeAnim,
            transform: [{ translateY: slideUpAnim }],
          }}
        >
          <Text style={styles.brandTitle}>Tila</Text>
          <Text style={styles.brandSubtitle}>Welcome back!</Text>
          <Text style={styles.welcomeText}>
            Sign in to continue your journey
          </Text>
        </Animated.View>
      </View>

      {/* --- FORM SECTION --- */}
      <Animated.View
        style={[
          styles.formContainer,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideUpAnim }],
          },
        ]}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* EMAIL INPUT */}
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Email Address</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="mail-outline"
                size={22}
                color={THEME.primary}
                style={styles.inputIcon}
              />
              <TextInput
                placeholder="you@example.com"
                placeholderTextColor={THEME.textLight}
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                textContentType="emailAddress"
              />
            </View>
          </View>

          {/* PASSWORD INPUT */}
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Password</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="lock-closed-outline"
                size={22}
                color={THEME.primary}
                style={styles.inputIcon}
              />
              <TextInput
                placeholder="Enter your password"
                placeholderTextColor={THEME.textLight}
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={secureTextEntry}
                textContentType="password"
              />
              <TouchableOpacity
                onPress={() => setSecureTextEntry(!secureTextEntry)}
                style={styles.eyeIcon}
              >
                <Ionicons
                  name={secureTextEntry ? "eye-off-outline" : "eye-outline"}
                  size={22}
                  color={THEME.textLight}
                />
              </TouchableOpacity>
            </View>

            {/* FORGOT PASSWORD */}
            <TouchableOpacity
              style={styles.forgotContainer}
              onPress={() => router.push("../Auth/ForgotPassword")}
            >
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>
          </View>

          {/* LOGIN BUTTON */}
          <TouchableOpacity
            style={styles.loginButton}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.9}
          >
            {loading ? (
              <ActivityIndicator color={THEME.white} />
            ) : (
              <>
                <Text style={styles.loginButtonText}>Sign In</Text>
                <Ionicons name="arrow-forward" size={22} color={THEME.white} />
              </>
            )}
          </TouchableOpacity>

          {/* DIVIDER */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* GOOGLE LOGIN BUTTON */}
          <TouchableOpacity
            style={styles.googleButton}
            onPress={handleGoogleLogin}
            disabled={loading}
            activeOpacity={0.9}
          >
            <Image
              source={{
                uri: "https://cdn-icons-png.flaticon.com/512/2991/2991148.png",
              }}
              style={styles.googleIcon}
            />
            <Text style={styles.googleButtonText}>Sign in with Google</Text>
          </TouchableOpacity>

          {/* SIGN UP LINK */}
          <View style={styles.signupContainer}>
            <Text style={styles.signupText}>Don't have an account? </Text>
            <TouchableOpacity onPress={() => router.push("../Account/account")}>
              <Text style={styles.signupLink}>Create Account</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Animated.View>

      {/* --- CUSTOM ALERT MODAL --- */}
      <Modal
        visible={showAlertModal}
        transparent
        animationType="fade"
        onRequestClose={closeAlert}
      >
        <View style={styles.modalOverlay}>
          <Animated.View
            style={[
              styles.alertBox,
              {
                opacity: alertModalFadeAnim,
                transform: [
                  {
                    scale: alertModalFadeAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.9, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <View
              style={[
                styles.alertIcon,
                {
                  backgroundColor:
                    alertConfig.type === "error"
                      ? "#FFEBEE"
                      : alertConfig.type === "warning"
                        ? "#FFF3E0"
                        : "#E8F5E9",
                },
              ]}
            >
              <Ionicons
                name={
                  alertConfig.type === "error"
                    ? "close-circle"
                    : alertConfig.type === "warning"
                      ? "warning"
                      : "checkmark-circle"
                }
                size={36}
                color={
                  alertConfig.type === "error"
                    ? THEME.error
                    : alertConfig.type === "warning"
                      ? THEME.warning
                      : THEME.success
                }
              />
            </View>
            <Text style={styles.alertTitle}>{alertConfig.title}</Text>
            <Text style={styles.alertMsg}>{alertConfig.message}</Text>
            <TouchableOpacity
              style={[
                styles.alertBtn,
                {
                  backgroundColor:
                    alertConfig.type === "error"
                      ? THEME.error
                      : alertConfig.type === "warning"
                        ? THEME.warning
                        : THEME.success,
                },
              ]}
              onPress={closeAlert}
            >
              <Text style={styles.alertBtnText}>Okay</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.lightBg,
  },
  backgroundContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  floatingCircle: {
    position: "absolute",
    borderRadius: 500,
    opacity: 0.4,
  },
  circle1: {
    width: 300,
    height: 300,
    backgroundColor: THEME.primary,
    top: -150,
    right: -100,
  },
  circle2: {
    width: 200,
    height: 200,
    backgroundColor: THEME.primary,
    bottom: "30%",
    left: -50,
  },
  circle3: {
    width: 150,
    height: 150,
    backgroundColor: THEME.primary,
    bottom: 100,
    right: -30,
  },
  googleButton: {
    marginTop: 12,
    backgroundColor: THEME.white,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#E6E6F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 3,
  },
  googleButtonText: {
    marginLeft: 8,
    color: "#111827",
    fontWeight: "700",
    fontSize: 15,
  },
  header: {
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight + 40 : 80,
    paddingHorizontal: 30,
    alignItems: "center",
  },
  logoContainer: {
    marginBottom: 24,
  },
  logo: {
    width: 100,
    height: 100,
    borderRadius: 28,
    backgroundColor: THEME.primary,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: THEME.primary,
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 15,
  },
  brandTitle: {
    fontSize: 42,
    fontWeight: "800",
    color: THEME.primary,
    letterSpacing: -1,
    marginBottom: 8,
  },
  brandSubtitle: {
    fontSize: 24,
    fontWeight: "600",
    color: THEME.textDark,
    marginBottom: 8,
  },
  welcomeText: {
    fontSize: 16,
    color: THEME.textLight,
    textAlign: "center",
    lineHeight: 22,
  },
  formContainer: {
    flex: 1,
    backgroundColor: THEME.white,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    marginTop: 40,
    paddingTop: 40,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: -10,
    },
    shadowOpacity: 0.05,
    shadowRadius: 20,
    elevation: 10,
  },
  scrollContent: {
    paddingHorizontal: 30,
    paddingBottom: 30,
  },
  inputContainer: {
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: THEME.textDark,
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9F9F9",
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 56,
    borderWidth: 1,
    borderColor: THEME.primary,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    color: THEME.textDark,
    fontSize: 16,
    height: "100%",
    borderColor: THEME.primary,
    borderWidth: 1,
  },
  eyeIcon: {
    padding: 8,
  },
  forgotContainer: {
    alignSelf: "flex-end",
    marginTop: 12,
  },
  forgotText: {
    color: THEME.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  loginButton: {
    backgroundColor: THEME.primary,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 16,
    height: 56,
    marginTop: 16,
    shadowColor: THEME.primary,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 5,
  },
  loginButtonText: {
    color: THEME.white,
    fontSize: 18,
    fontWeight: "700",
    marginRight: 8,
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 32,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#F0F0F0",
  },
  dividerText: {
    marginHorizontal: 16,
    color: THEME.textLight,
    fontSize: 14,
  },
  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9F9F9",
    borderRadius: 16,
    height: 56,
    borderWidth: 1,
    borderColor: "#F0F0F0",
  },
  googleIcon: {
    width: 24,
    height: 24,
    marginRight: 12,
  },
  googleButtonText: {
    color: THEME.textDark,
    fontSize: 16,
    fontWeight: "600",
  },
  signupContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 32,
  },
  signupText: {
    color: THEME.textLight,
    fontSize: 16,
  },
  signupLink: {
    color: THEME.primary,
    fontSize: 16,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  helpButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 20,
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
  },
  helpText: {
    color: THEME.textLight,
    fontSize: 14,
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  alertBox: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: THEME.white,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 10,
  },
  alertIcon: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  alertTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: THEME.textDark,
    marginBottom: 12,
    textAlign: "center",
  },
  alertMsg: {
    fontSize: 16,
    color: THEME.textLight,
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 22,
  },
  alertBtn: {
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderRadius: 12,
    width: "100%",
    alignItems: "center",
  },
  alertBtnText: {
    color: THEME.white,
    fontSize: 16,
    fontWeight: "700",
  },
});

export default Login;
