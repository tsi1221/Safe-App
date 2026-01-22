import { Ionicons } from "@expo/vector-icons";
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
  View,
} from "react-native";
import { supabase } from "../../supa/supabase-client";

// --- THEME CONFIG ---
const THEME = {
  primary: "#7A2CFF",
  primaryLight: "#9A5CFF",
  primaryDark: "#5A00CC",
  white: "#FFFFFF",
  lightBg: "#F8F5FF",
  textDark: "#121212",
  textLight: "#666666",
  success: "#7A2CFF",
  error: "#FF5252",
  warning: "#7A2CFF",
};

const { width, height } = Dimensions.get("window");

// Ethiopian phone number validation
const validateEthiopianPhone = (phone) => {
  const cleanPhone = phone.replace(/\s/g, "");
  const patterns = [/^\+2519\d{8}$/, /^2519\d{8}$/, /^09\d{8}$/, /^9\d{8}$/];
  return patterns.some((pattern) => pattern.test(cleanPhone));
};

const formatPhoneNumber = (phone) => {
  const cleanPhone = phone.replace(/\D/g, "");
  if (cleanPhone.startsWith("251") && cleanPhone.length === 11) {
    return `+${cleanPhone}`;
  } else if (cleanPhone.startsWith("9") && cleanPhone.length === 9) {
    return `+251${cleanPhone}`;
  } else if (cleanPhone.startsWith("09") && cleanPhone.length === 10) {
    return `+251${cleanPhone.substring(1)}`;
  } else if (cleanPhone.startsWith("+251") && cleanPhone.length === 13) {
    return cleanPhone;
  }
  return phone;
};

// Username validation
const validateUsername = (username) => {
  if (!username) return "Username is required";
  if (username.length < 3) return "Username must be at least 3 characters";
  if (username.length > 30) return "Username must be less than 30 characters";
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
    return "Username can only contain letters, numbers, dots, dashes, and underscores";
  }
  return "";
};

const Account = () => {
  const router = useRouter();

  // --- State ---
  const [formData, setFormData] = useState({
    username: "",
    phoneNumber: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [loading, setLoading] = useState(false);
  const [secureTextEntry, setSecureTextEntry] = useState(true);
  const [secureConfirmEntry, setSecureConfirmEntry] = useState(true);
  const [phoneError, setPhoneError] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [phonePrefix, setPhonePrefix] = useState("+251");
  const [checkingUsername, setCheckingUsername] = useState(false);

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

  // --- Animation On Mount ---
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
      Animated.spring(logoScaleAnim, {
        toValue: 1,
        friction: 3,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // --- Helper Functions ---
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
        router.replace("../Login/Login");
      }
    });
  };

  const handleChange = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === "phoneNumber") {
      const fullPhone = phonePrefix + value;
      if (value && !validateEthiopianPhone(fullPhone)) {
        setPhoneError("Please enter a valid Ethiopian phone number");
      } else {
        setPhoneError("");
      }
    }

    if (name === "username") {
      const error = validateUsername(value);
      setUsernameError(error);
      if (!error && value.length >= 3) {
        checkUsernameAvailability(value);
      }
    }
  };

  const checkUsernameAvailability = async (username) => {
    if (username.length < 3) return;

    setCheckingUsername(true);
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("username")
        .eq("username", username.toLowerCase())
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setUsernameError("Username is already taken");
      } else {
        setUsernameError("");
      }
    } catch (error) {
      console.error("Error checking username:", error);
    } finally {
      setCheckingUsername(false);
    }
  };

  const handlePrefixChange = (prefix) => {
    setPhonePrefix(prefix);
    const fullPhone = prefix + formData.phoneNumber;
    if (formData.phoneNumber && !validateEthiopianPhone(fullPhone)) {
      setPhoneError("Please enter a valid Ethiopian phone number");
    } else {
      setPhoneError("");
    }
  };

  // --- Validation & Submit ---
  const handleSignUp = async () => {
    Keyboard.dismiss();
    const { username, phoneNumber, email, password, confirmPassword } =
      formData;

    // 1. Basic Validation
    if (!username || !phoneNumber || !email || !password || !confirmPassword) {
      return showAlert(
        "Missing Fields",
        "Please fill in all details.",
        "warning",
      );
    }

    // 2. Username Validation
    const usernameError = validateUsername(username);
    if (usernameError) {
      return showAlert("Invalid Username", usernameError, "error");
    }

    // 3. Ethiopian Phone Validation
    const fullPhone = phonePrefix + phoneNumber;
    if (!validateEthiopianPhone(fullPhone)) {
      return showAlert(
        "Invalid Phone Number",
        "Please enter a valid Ethiopian phone number.\n\nAccepted formats:\n• 9XXXXXXXX\n• 09XXXXXXXX\n• +2519XXXXXXXX",
        "error",
      );
    }

    // 4. Email Validation
    const emailRegex = /^\S+@\S+\.\S+$/;
    if (!emailRegex.test(email)) {
      return showAlert(
        "Invalid Email",
        "Please enter a valid email address.",
        "error",
      );
    }

    // 5. Password Validation
    if (password.length < 6) {
      return showAlert(
        "Weak Password",
        "Password must be at least 6 characters.",
        "warning",
      );
    }

    if (password !== confirmPassword) {
      return showAlert("Password Mismatch", "Passwords do not match.", "error");
    }

    setLoading(true);

    try {
      // Format phone number to international format
      const formattedPhone = formatPhoneNumber(fullPhone);

      // 6. Supabase Sign Up with username in metadata
      const { data: authData, error: signUpError } = await supabase.auth.signUp(
        {
          email: email.toLowerCase().trim(),
          password: password,
          options: {
            data: {
              phone: formattedPhone,
              email: email.toLowerCase().trim(),
              username: username.toLowerCase().trim(),
              full_name: username, // Use username as initial full name
            },
          },
        },
      );

      if (signUpError) throw signUpError;

      const user = authData.user;
      if (!user) throw new Error("User creation failed.");

      // 7. The trigger will automatically create the profile
      // Wait a moment for the trigger to execute
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // 8. Success
      showAlert(
        "Account Created Successfully!",
        `Welcome to Tila, ${username}!\n\nYour account has been created.\n\nUsername: ${username}\nPhone: ${formattedPhone}\nEmail: ${email}\n\nPlease check your email to verify your account.`,
        "success",
      );

      // Clear form
      setFormData({
        username: "",
        phoneNumber: "",
        email: "",
        password: "",
        confirmPassword: "",
      });
    } catch (error) {
      console.error("Registration Error:", error);
      let msg = error.message;
      if (msg.includes("already registered")) {
        msg = "This email or username is already in use.";
      }
      if (msg.includes("duplicate key")) {
        msg = "This username or email is already taken.";
      }
      showAlert("Registration Failed", msg, "error");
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

          <Text style={styles.welcomeText}>
            Join Tila and start your journey today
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
          {/* USERNAME INPUT */}
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Username</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="person-outline"
                size={22}
                color={THEME.primary}
                style={styles.inputIcon}
              />
              <TextInput
                placeholder="Enter a username"
                placeholderTextColor={THEME.textLight}
                style={styles.input}
                value={formData.username}
                onChangeText={(t) => handleChange("username", t)}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={30}
              />
              {checkingUsername && (
                <ActivityIndicator size="small" color={THEME.primary} />
              )}
            </View>
            {usernameError ? (
              <Text style={styles.errorText}>{usernameError}</Text>
            ) : (
              <Text style={styles.hintText}>
                3-30 characters. Letters, numbers, dots, dashes, and underscores
                only.
              </Text>
            )}
          </View>

          {/* PHONE NUMBER INPUT */}
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Phone Number</Text>
            <View style={styles.phoneInputContainer}>
              <View style={styles.phonePrefixContainer}>
                <Text style={styles.phonePrefixText}>{phonePrefix}</Text>
              </View>
              <TextInput
                placeholder="9XXXXXXXX"
                placeholderTextColor={THEME.textLight}
                style={[styles.input, styles.phoneInput]}
                value={formData.phoneNumber}
                onChangeText={(t) => handleChange("phoneNumber", t)}
                keyboardType="phone-pad"
                maxLength={10}
              />
            </View>
            {phoneError ? (
              <Text style={styles.errorText}>{phoneError}</Text>
            ) : (
              <Text style={styles.hintText}></Text>
            )}

            {/* Phone Format Options */}
          </View>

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
                value={formData.email}
                onChangeText={(t) => handleChange("email", t)}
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
                placeholder="Create a strong password"
                placeholderTextColor={THEME.textLight}
                style={styles.input}
                value={formData.password}
                onChangeText={(t) => handleChange("password", t)}
                secureTextEntry={secureTextEntry}
                textContentType="newPassword"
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
            <Text style={styles.hintText}>Minimum 6 characters</Text>
          </View>

          {/* CONFIRM PASSWORD INPUT */}
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Confirm Password</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="shield-checkmark-outline"
                size={22}
                color={THEME.primary}
                style={styles.inputIcon}
              />
              <TextInput
                placeholder="Re-enter your password"
                placeholderTextColor={THEME.textLight}
                style={styles.input}
                value={formData.confirmPassword}
                onChangeText={(t) => handleChange("confirmPassword", t)}
                secureTextEntry={secureConfirmEntry}
                textContentType="newPassword"
              />
              <TouchableOpacity
                onPress={() => setSecureConfirmEntry(!secureConfirmEntry)}
                style={styles.eyeIcon}
              >
                <Ionicons
                  name={secureConfirmEntry ? "eye-off-outline" : "eye-outline"}
                  size={22}
                  color={THEME.textLight}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* SIGN UP BUTTON */}
          <TouchableOpacity
            style={[
              styles.signupButton,
              (loading || checkingUsername || usernameError || phoneError) &&
                styles.disabledButton,
            ]}
            onPress={handleSignUp}
            disabled={
              loading || checkingUsername || !!usernameError || !!phoneError
            }
            activeOpacity={0.9}
          >
            {loading ? (
              <ActivityIndicator color={THEME.white} />
            ) : (
              <>
                <Text style={styles.signupButtonText}>Create Account</Text>
                <Ionicons name="arrow-forward" size={22} color={THEME.white} />
              </>
            )}
          </TouchableOpacity>

          {/* LOGIN LINK */}
          <View style={styles.loginContainer}>
            <Text style={styles.loginText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => router.push("../Login/Login")}>
              <Text style={styles.loginLink}>Sign In</Text>
            </TouchableOpacity>
          </View>

          <View style={{ paddingBottom: 120 }}></View>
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
              <Text style={styles.alertBtnText}>
                {alertConfig.type === "success" ? "Go to Login" : "Okay"}
              </Text>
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
    backgroundColor: "#7A2CFF",
    top: -150,
    right: -100,
  },
  circle2: {
    width: 200,
    height: 200,
   backgroundColor: "#440da3ff",
    bottom: "30%",
    left: -50,
  },
  circle3: {
    width: 150,
    height: 150,
      backgroundColor: "#7A2CFF",
    bottom: 100,
    right: -30,
  },
  header: {
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight + 40 : 80,
    paddingHorizontal: 30,
    alignItems: "center",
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
    paddingBottom: 20,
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
  phoneInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderColor: THEME.primaryLight,
    borderWidth: 1,
    borderRadius: 16,
  },
  phonePrefixContainer: {
    backgroundColor: "#F9F9F9",
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
    borderWidth: 1,
    borderColor: "#F0F0F0",
    borderRightWidth: 0,
    height: 56,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  phonePrefixText: {
    fontSize: 16,
    fontWeight: "600",
    color: THEME.primary,
  },
  phoneInput: {
    flex: 1,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
  },
  phoneFormatContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    flexWrap: "wrap",
  },
  phoneFormatText: {
    fontSize: 13,
    color: THEME.textLight,
    marginRight: 8,
  },
  phoneFormatOption: {
    fontSize: 13,
    color: THEME.primary,
    backgroundColor: "#F8F5FF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 8,
    marginBottom: 4,
  },
  activeFormat: {
    backgroundColor: THEME.primary,
    color: THEME.white,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9F9F9",
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 56,
    borderWidth: 1,
    borderColor: THEME.primaryLight,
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
  errorText: {
    color: THEME.error,
    fontSize: 13,
    marginTop: 4,
  },
  hintText: {
    color: THEME.textLight,
    fontSize: 13,
    marginTop: 4,
    fontStyle: "italic",
  },
  signupButton: {
    backgroundColor: THEME.primary,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 16,
    height: 56,
    marginTop: 16,
    marginBottom: 24,
    shadowColor: THEME.primary,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 5,
  },
  disabledButton: {
    opacity: 0.6,
  },
  signupButtonText: {
    color: THEME.white,
    fontSize: 18,
    fontWeight: "700",
    marginRight: 8,
  },
  loginContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  loginText: {
    color: THEME.textLight,
    fontSize: 16,
  },
  loginLink: {
    color: THEME.primary,
    fontSize: 16,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  termsContainer: {
    paddingHorizontal: 30,
    paddingVertical: 20,
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
  },
  termsText: {
    color: THEME.textLight,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
  termsLink: {
    color: THEME.primary,
    fontWeight: "600",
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

export default Account;
