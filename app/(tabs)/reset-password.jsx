import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { supabase } from "../supa/supabase-client";

// --- THEME CONFIG (Same as Login) ---
const THEME = {
  primary: "#7A2CFF",
  primaryLight: "#9A5CFF",
  primaryDark: "#7A2CFF",
  white: "#FFFFFF",
  lightBg: "#F8F5FF",
  textDark: "#121212",
  textLight: "#666666",
  googleRed: "#DB4437",
  googleBlue: "#7A2CFF",
  success: "#4CAF50",
  error: "#FF5252",
  warning: "#FFC107",
};

const { width, height } = Dimensions.get("window");

export default function ResetPassword() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [secureTextEntry, setSecureTextEntry] = useState(true);
  const [confirmSecureTextEntry, setConfirmSecureTextEntry] = useState(true);
  const [isValidLink, setIsValidLink] = useState(false);
  const [linkError, setLinkError] = useState("");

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
  const alertModalFadeAnim = useRef(new Animated.Value(0)).current;

  // --- Animation Logic ---
  useEffect(() => {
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
    }).start(() => {
      setShowAlertModal(false);
      if (alertConfig.type === "success") {
        router.replace("../screens/Login/Login");
      }
    });
  };

  useEffect(() => {
    const handleDeepLink = async (url) => {
      try {
        // Supabase puts tokens in the URL fragment (after #)
        const hash = url.split("#")[1];
        if (!hash) throw new Error("Missing reset tokens");

        const params = Object.fromEntries(
          hash.split("&").map((param) => {
            const [key, value] = param.split("=");
            return [key, decodeURIComponent(value)];
          }),
        );

        const { access_token, refresh_token, type } = params;

        if (type !== "recovery") {
          throw new Error("Invalid reset link type");
        }

        if (!access_token || !refresh_token) {
          throw new Error("Missing reset tokens");
        }

        // Set Supabase session
        const { error } = await supabase.auth.setSession({
          access_token,
          refresh_token,
        });

        if (error) throw error;

        setIsValidLink(true);
      } catch (err) {
        console.error("Reset link validation error:", err);
        setLinkError(
          err.message.includes("expired")
            ? "This reset link has expired. Please request a new one."
            : "Invalid or corrupted reset link.",
        );
      }
    };

    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink(url);
    });

    const sub = Linking.addEventListener("url", ({ url }) => {
      handleDeepLink(url);
    });

    return () => sub.remove();
  }, []);

  const updatePassword = async () => {
    Keyboard.dismiss();

    // Validation
    if (!password || !confirmPassword) {
      showAlert(
        "Missing Info",
        "Please enter both password fields.",
        "warning",
      );
      return;
    }

    if (password.length < 6) {
      showAlert(
        "Password Too Short",
        "Password must be at least 6 characters long.",
        "warning",
      );
      return;
    }

    if (password !== confirmPassword) {
      showAlert(
        "Password Mismatch",
        "Passwords do not match. Please try again.",
        "error",
      );
      return;
    }

    // Check if link is valid
    if (!isValidLink && !linkError) {
      showAlert(
        "Invalid Session",
        "Please use a valid password reset link.",
        "error",
      );
      return;
    }

    setLoading(true);

    try {
      // Update user password
      const { error } = await supabase.auth.updateUser({
        password: password.trim(),
      });

      if (error) throw error;

      // Sign out after password reset (security best practice)
      await supabase.auth.signOut();

      showAlert(
        "Success!",
        "Your password has been reset successfully. You can now log in with your new password.",
        "success",
      );

      // Clear fields
      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      console.error("Password reset error:", error);

      let errorMessage = "Failed to reset password. Please try again.";

      if (error.message.includes("session")) {
        errorMessage =
          "Your reset session has expired. Please request a new password reset.";
      } else if (error.message.includes("JWT")) {
        errorMessage =
          "Invalid or expired reset token. Please request a new password reset.";
      } else if (error.message.includes("same as current")) {
        errorMessage =
          "New password cannot be the same as your current password.";
      }

      showAlert("Reset Failed", errorMessage, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    router.replace("Login");
  };

  // If there's a link error, show a different UI
  if (linkError) {
    return (
      <View style={styles.container}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={THEME.lightBg}
          translucent
        />

        <View style={styles.backgroundContainer}>
          <View style={[styles.floatingCircle, styles.circle1]} />
          <View style={[styles.floatingCircle, styles.circle2]} />
          <View style={[styles.floatingCircle, styles.circle3]} />
        </View>

        <View style={styles.header}>
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideUpAnim }],
            }}
          >
            <Text style={styles.brandTitle}>Tila</Text>
            <Text style={styles.brandSubtitle}>Link Expired</Text>
          </Animated.View>
        </View>

        <Animated.View style={[styles.formContainer, { opacity: fadeAnim }]}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.errorContainer}>
              <Ionicons
                name="alert-circle-outline"
                size={60}
                color={THEME.error}
              />
              <Text style={styles.errorTitle}>Invalid Reset Link</Text>
              <Text style={styles.errorMessage}>{linkError}</Text>

              <TouchableOpacity
                style={styles.backToLoginButton}
                onPress={handleBack}
              >
                <Text style={styles.backToLoginButtonText}>Back to Login</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.requestNewButton}
                onPress={() => router.push("../screens/Login/ForgotPassword")}
              >
                <Text style={styles.requestNewButtonText}>
                  Request New Reset Link
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    );
  }

  // Normal reset password UI
  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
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
          {/* Back Button */}
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={24} color={THEME.primary} />
          </TouchableOpacity>

          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideUpAnim }],
            }}
          >
            <Text style={styles.brandTitle}>Tila</Text>
            <Text style={styles.brandSubtitle}>New Password</Text>
            <Text style={styles.welcomeText}>
              {isValidLink
                ? "Create a strong new password for your account"
                : "Loading reset link..."}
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
            keyboardShouldPersistTaps="handled"
          >
            {!isValidLink && !linkError ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={THEME.primary} />
                <Text style={styles.loadingText}>Validating reset link...</Text>
              </View>
            ) : (
              <>
                {/* PASSWORD INPUT */}
                <View style={styles.inputContainer}>
                  <Text style={styles.inputLabel}>New Password</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons
                      name="lock-closed-outline"
                      size={22}
                      color={THEME.primary}
                      style={styles.inputIcon}
                    />
                    <TextInput
                      placeholder="Enter new password"
                      placeholderTextColor={THEME.textLight}
                      style={styles.input}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={secureTextEntry}
                      textContentType="newPassword"
                      autoCapitalize="none"
                      editable={!loading}
                      returnKeyType="next"
                    />
                    <TouchableOpacity
                      onPress={() => setSecureTextEntry(!secureTextEntry)}
                      style={styles.eyeIcon}
                    >
                      <Ionicons
                        name={
                          secureTextEntry ? "eye-off-outline" : "eye-outline"
                        }
                        size={22}
                        color={THEME.textLight}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* CONFIRM PASSWORD INPUT */}
                <View style={styles.inputContainer}>
                  <Text style={styles.inputLabel}>Confirm Password</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons
                      name="lock-closed-outline"
                      size={22}
                      color={THEME.primary}
                      style={styles.inputIcon}
                    />
                    <TextInput
                      placeholder="Confirm your password"
                      placeholderTextColor={THEME.textLight}
                      style={styles.input}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry={confirmSecureTextEntry}
                      textContentType="newPassword"
                      autoCapitalize="none"
                      editable={!loading}
                      returnKeyType="done"
                      onSubmitEditing={updatePassword}
                    />
                    <TouchableOpacity
                      onPress={() =>
                        setConfirmSecureTextEntry(!confirmSecureTextEntry)
                      }
                      style={styles.eyeIcon}
                    >
                      <Ionicons
                        name={
                          confirmSecureTextEntry
                            ? "eye-off-outline"
                            : "eye-outline"
                        }
                        size={22}
                        color={THEME.textLight}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* PASSWORD REQUIREMENTS */}
                <View style={styles.requirementsContainer}>
                  <Text style={styles.requirementsTitle}>
                    Password Requirements:
                  </Text>
                  <View style={styles.requirementItem}>
                    <Ionicons
                      name={
                        password.length >= 6
                          ? "checkmark-circle"
                          : "ellipse-outline"
                      }
                      size={16}
                      color={
                        password.length >= 6 ? THEME.success : THEME.textLight
                      }
                    />
                    <Text
                      style={[
                        styles.requirementText,
                        password.length >= 6 && styles.requirementMet,
                      ]}
                    >
                      At least 6 characters
                    </Text>
                  </View>
                  <View style={styles.requirementItem}>
                    <Ionicons
                      name={
                        password === confirmPassword && password.length > 0
                          ? "checkmark-circle"
                          : "ellipse-outline"
                      }
                      size={16}
                      color={
                        password === confirmPassword && password.length > 0
                          ? THEME.success
                          : THEME.textLight
                      }
                    />
                    <Text
                      style={[
                        styles.requirementText,
                        password === confirmPassword &&
                          password.length > 0 &&
                          styles.requirementMet,
                      ]}
                    >
                      Passwords match
                    </Text>
                  </View>
                </View>

                {/* UPDATE BUTTON */}
                <TouchableOpacity
                  style={[
                    styles.updateButton,
                    loading && styles.updateButtonDisabled,
                  ]}
                  onPress={updatePassword}
                  disabled={loading || !isValidLink}
                  activeOpacity={0.9}
                >
                  {loading ? (
                    <ActivityIndicator color={THEME.white} />
                  ) : (
                    <>
                      <Text style={styles.updateButtonText}>
                        Reset Password
                      </Text>
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={22}
                        color={THEME.white}
                      />
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}

            {/* BACK TO LOGIN LINK */}
            <View style={styles.backToLoginContainer}>
              <Text style={styles.backToLoginText}>
                Remember your password?{" "}
              </Text>
              <TouchableOpacity onPress={handleBack} disabled={loading}>
                <Text style={styles.backToLoginLink}>Sign In</Text>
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
                activeOpacity={0.8}
              >
                <Text style={styles.alertBtnText}>
                  {alertConfig.type === "success" ? "Go to Login" : "Okay"}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
        </Modal>
      </View>
    </TouchableWithoutFeedback>
  );
}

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
  header: {
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight + 40 : 80,
    paddingHorizontal: 30,
    alignItems: "center",
  },
  backButton: {
    position: "absolute",
    left: 30,
    top: Platform.OS === "android" ? StatusBar.currentHeight + 40 : 80,
    zIndex: 10,
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    borderRadius: 12,
    padding: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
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
  loadingContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  loadingText: {
    marginTop: 20,
    color: THEME.textLight,
    fontSize: 16,
  },
  inputContainer: {
    marginBottom: 20,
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
  },
  eyeIcon: {
    padding: 8,
  },
  requirementsContainer: {
    backgroundColor: "rgba(122, 44, 255, 0.05)",
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    marginBottom: 24,
  },
  requirementsTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: THEME.primary,
    marginBottom: 12,
  },
  requirementItem: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  requirementText: {
    marginLeft: 12,
    fontSize: 14,
    color: THEME.textLight,
  },
  requirementMet: {
    color: THEME.success,
    fontWeight: "500",
  },
  updateButton: {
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
  updateButtonDisabled: {
    opacity: 0.5,
  },
  backToLoginContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 32,
  },
  backToLoginText: {
    color: THEME.textLight,
    fontSize: 16,
  },
  backToLoginLink: {
    color: THEME.primary,
    fontSize: 16,
    fontWeight: "700",
    textDecorationLine: "underline",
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
  errorContainer: {
    alignItems: "center",
    paddingVertical: 40,
  },
  errorTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: THEME.error,
    marginTop: 20,
    marginBottom: 10,
  },
  errorMessage: {
    fontSize: 16,
    color: THEME.textLight,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 30,
  },
  backToLoginButton: {
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginBottom: 12,
    width: "100%",
    alignItems: "center",
  },
  backToLoginButtonText: {
    color: THEME.white,
    fontSize: 16,
    fontWeight: "600",
  },
  requestNewButton: {
    backgroundColor: "transparent",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: THEME.primary,
    width: "100%",
    alignItems: "center",
  },
  requestNewButtonText: {
    color: THEME.primary,
    fontSize: 16,
    fontWeight: "600",
  },
});
