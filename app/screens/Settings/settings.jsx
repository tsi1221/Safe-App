import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  Keyboard,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../supa/supabase-client";

export default function SettingsScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editData, setEditData] = useState({
    full_name: "",
    phone: "",
    latitude: "",
    longitude: "",
  });

  // Track keyboard dismiss state
  const [keyboardDismissed, setKeyboardDismissed] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const modalAnim = useRef(new Animated.Value(0)).current;
  const skeletonAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadProfile();
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();

    // Skeleton animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(skeletonAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(skeletonAnim, {
          toValue: 0,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
    ).start();

    // Add keyboard listeners
    const showSubscription = Keyboard.addListener("keyboardDidShow", () => {
      setKeyboardDismissed(false);
    });
    const hideSubscription = Keyboard.addListener("keyboardDidHide", () => {
      setKeyboardDismissed(false); // Reset on hide
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const openEditModal = async () => {
    if (!profile) return;

    // If location is not set, try to get current location
    let initialLat = profile.latitude?.toString() || "";
    let initialLng = profile.longitude?.toString() || "";

    if (!initialLat || !initialLng) {
      try {
        const location = await getCurrentLocation();
        if (location) {
          initialLat = location.latitude.toString();
          initialLng = location.longitude.toString();
        }
      } catch (error) {
        console.log("Couldn't get current location:", error);
      }
    }

    setEditData({
      full_name: profile.full_name || "",
      phone: profile.phone || "",
      latitude: initialLat,
      longitude: initialLng,
    });
    setModalVisible(true);
    Animated.spring(modalAnim, {
      toValue: 1,
      tension: 50,
      friction: 7,
      useNativeDriver: true,
    }).start();
  };

  const getCurrentLocation = async () => {
    try {
      // Request permission
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Denied",
          "Location permission is required to get your current location. Please enable it in settings.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ],
        );
        return null;
      }

      // Get current location
      let location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        timeout: 10000, // 10 seconds timeout
      });

      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };
    } catch (error) {
      console.error("Error getting location:", error);
      Alert.alert(
        "Location Error",
        "Unable to get your current location. Please try again or enter coordinates manually.",
      );
      return null;
    }
  };

  const handleGetCurrentLocation = async () => {
    const location = await getCurrentLocation();
    if (location) {
      setEditData((prev) => ({
        ...prev,
        latitude: location.latitude.toString(),
        longitude: location.longitude.toString(),
      }));
    }
  };

  const closeModal = () => {
    Animated.timing(modalAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      setModalVisible(false);
      // Reset keyboard state
      setKeyboardDismissed(false);
    });
  };

  const loadProfile = async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) {
        router.replace("/screens/Login/Login");
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select(
          "full_name, email, phone, avatar_url, latitude, longitude, username",
        )
        .eq("id", user.id)
        .single();

      if (error) throw error;

      // If no location set, try to get current location and update
      if (!data.latitude || !data.longitude) {
        try {
          const location = await getCurrentLocation();
          if (location) {
            const { error: updateError } = await supabase
              .from("profiles")
              .update({
                latitude: location.latitude,
                longitude: location.longitude,
                updated_at: new Date().toISOString(),
              })
              .eq("id", user.id);

            if (!updateError) {
              data.latitude = location.latitude;
              data.longitude = location.longitude;
            }
          }
        } catch (locationError) {
          console.log("Couldn't set location automatically:", locationError);
        }
      }

      setProfile(data || {});
    } catch (e) {
      console.warn("Failed to load profile", e.message || e);
      Alert.alert("Error", "Failed to load profile");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadProfile();
  };

  const handleSaveProfile = async () => {
    if (!editData.full_name.trim()) {
      Alert.alert("Missing Information", "Please enter your full name");
      return;
    }

    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) {
        router.replace("/screens/Login/Login");
        return;
      }

      const updateData = {
        full_name: editData.full_name.trim(),
        phone: editData.phone.trim() || null,
        updated_at: new Date().toISOString(),
      };

      // Add latitude and longitude if provided
      if (editData.latitude.trim() && editData.longitude.trim()) {
        const lat = parseFloat(editData.latitude);
        const lng = parseFloat(editData.longitude);

        if (!isNaN(lat) && !isNaN(lng)) {
          updateData.latitude = lat;
          updateData.longitude = lng;
        } else {
          Alert.alert(
            "Invalid Coordinates",
            "Please enter valid latitude and longitude numbers.",
          );
          setSaving(false);
          return;
        }
      }

      const { error } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", user.id);

      if (error) throw error;

      Alert.alert("Success", "Profile updated successfully!", [
        {
          text: "OK",
          onPress: () => {
            closeModal();
            loadProfile();
          },
        },
      ]);
    } catch (error) {
      console.error("Error updating profile:", error);
      Alert.alert("Error", "Failed to update profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          try {
            await supabase.auth.signOut();
            router.replace("/screens/Login/Login");
          } catch (e) {
            Alert.alert("Logout failed", e.message || String(e));
          }
        },
      },
    ]);
  };

  const openInMaps = (lat, lng) => {
    if (!lat || !lng) {
      Alert.alert(
        "Location unavailable",
        "No location saved for this account.",
      );
      return;
    }
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${lat},${lng}`,
    )}`;
    Linking.openURL(url).catch((err) =>
      console.warn("Failed to open maps", err),
    );
  };

  const avatarInitials = (name) => {
    if (!name) return "?";
    return name
      .split(" ")
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  };

  const formatLocation = (lat, lng) => {
    if (!lat || !lng) return "Not set";
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  };

  const renderSkeleton = () => {
    const opacity = skeletonAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.3, 0.7],
    });

    return (
      <View style={styles.skeletonContainer}>
        <View style={styles.skeletonHeader}>
          <View style={styles.skeletonAvatar} />
          <View style={styles.skeletonInfo}>
            <View style={styles.skeletonLine} />
            <View style={styles.skeletonLineShort} />
            <View style={styles.skeletonLineShorter} />
          </View>
        </View>

        <View style={styles.skeletonSection}>
          <View style={styles.skeletonSectionTitle} />
          <View style={styles.skeletonSectionLine} />
          <View style={styles.skeletonSectionLine} />
        </View>

        <View style={styles.skeletonButton} />
      </View>
    );
  };

  const EditProfileModal = () => (
    <Modal
      animationType="fade"
      transparent={true}
      visible={modalVisible}
      onRequestClose={closeModal}
    >
      <View style={styles.modalOverlay}>
        <Animated.View
          style={[
            styles.modalContent,
            {
              transform: [
                {
                  translateY: modalAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [300, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Edit Profile</Text>
            <TouchableOpacity
              onPress={closeModal}
              style={styles.closeButton}
              disabled={saving}
            >
              <Ionicons name="close" size={24} color="#8E8E93" />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.modalBody}
            keyboardShouldPersistTaps="handled" // Fix: Prevent keyboard from closing on tap
            keyboardDismissMode="none" // Prevent keyboard from dismissing on scroll
          >
            <View style={styles.avatarPreview}>
              <View style={styles.largeAvatar}>
                <Text style={styles.largeAvatarText}>
                  {avatarInitials(editData.full_name)}
                </Text>
              </View>
              <Text style={styles.avatarHint}>
                {editData.full_name || "Your Avatar"}
              </Text>
            </View>

            <View style={styles.inputGroup}>
              <View style={styles.inputLabelRow}>
                <Ionicons name="person" size={20} color="#7A2CFF" />
                <Text style={styles.inputLabel}>Full Name *</Text>
              </View>
              <TextInput
                style={styles.textInput}
                value={editData.full_name}
                onChangeText={(text) =>
                  setEditData((prev) => ({ ...prev, full_name: text }))
                }
                blurOnSubmit={false}
                onFocus={() => setKeyboardDismissed(false)}
                placeholder="Enter your full name"
                placeholderTextColor="#999"
                maxLength={50}
                autoCorrect={false}
                autoCapitalize="words"
              />
              <Text style={styles.charCounter}>
                {editData.full_name.length}/50
              </Text>
            </View>

            <View style={styles.inputGroup}>
              <View style={styles.inputLabelRow}>
                <Ionicons name="call" size={20} color="#7A2CFF" />
                <Text style={styles.inputLabel}>Phone Number</Text>
              </View>
              <TextInput
                style={styles.textInput}
                value={editData.phone}
                onChangeText={(text) =>
                  setEditData((prev) => ({ ...prev, phone: text }))
                }
                blurOnSubmit={false}
                onFocus={() => setKeyboardDismissed(false)}
                placeholder="e.g., +1 (555) 123-4567"
                placeholderTextColor="#999"
                keyboardType="phone-pad"
                maxLength={20}
                autoCorrect={false}
              />
            </View>

            <View style={styles.inputGroup}>
              <View style={styles.inputLabelRow}>
                <Ionicons name="location" size={20} color="#7A2CFF" />
                <Text style={styles.inputLabel}>Location Coordinates</Text>
              </View>
              <TouchableOpacity
                style={styles.locationButtonModal}
                onPress={handleGetCurrentLocation}
                disabled={saving}
              >
                <Ionicons name="navigate" size={20} color="#7A2CFF" />
                <Text style={styles.locationButtonTextModal}>
                  Use Current Location
                </Text>
              </TouchableOpacity>
              <View style={styles.coordinatesRow}>
                <View style={styles.coordinateInput}>
                  <Text style={styles.coordinateLabel}>Latitude</Text>
                  <TextInput
                    style={styles.textInput}
                    value={editData.latitude}
                    onChangeText={(text) =>
                      setEditData((prev) => ({ ...prev, latitude: text }))
                    }
                    blurOnSubmit={false}
                    onFocus={() => setKeyboardDismissed(false)}
                    placeholder="e.g., 37.7749"
                    placeholderTextColor="#999"
                    keyboardType="numbers-and-punctuation" // Better for decimal input
                    autoCorrect={false}
                    autoCapitalize="none"
                    returnKeyType="next"
                  />
                </View>
                <View style={styles.coordinateInput}>
                  <Text style={styles.coordinateLabel}>Longitude</Text>
                  <TextInput
                    style={styles.textInput}
                    value={editData.longitude}
                    onChangeText={(text) =>
                      setEditData((prev) => ({ ...prev, longitude: text }))
                    }
                    blurOnSubmit={false}
                    onFocus={() => setKeyboardDismissed(false)}
                    placeholder="e.g., -122.4194"
                    placeholderTextColor="#999"
                    keyboardType="numbers-and-punctuation" // Better for decimal input
                    autoCorrect={false}
                    autoCapitalize="none"
                    returnKeyType="done"
                  />
                </View>
              </View>
              <Text style={styles.inputHint}>
                Optional: Set your default location for emergency services
              </Text>
            </View>

            <View style={styles.tipsContainer}>
              <View style={styles.tipHeader}>
                <Ionicons name="information-circle" size={20} color="#FF9500" />
                <Text style={styles.tipTitle}>Tips</Text>
              </View>
              <View style={styles.tipItem}>
                <View style={styles.tipBullet} />
                <Text style={styles.tipText}>
                  Your full name is required for identification
                </Text>
              </View>
              <View style={styles.tipItem}>
                <View style={styles.tipBullet} />
                <Text style={styles.tipText}>
                  Phone number helps emergency contacts reach you
                </Text>
              </View>
              <View style={styles.tipItem}>
                <View style={styles.tipBullet} />
                <Text style={styles.tipText}>
                  Tap "Use Current Location" to automatically set your
                  coordinates
                </Text>
              </View>
              <View style={styles.tipItem}>
                <View style={styles.tipBullet} />
                <Text style={styles.tipText}>
                  Location coordinates should be in decimal format (e.g.,
                  9.0054, 38.7636)
                </Text>
              </View>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={closeModal}
              disabled={saving}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.saveButton,
                (!editData.full_name.trim() || saving) &&
                  styles.saveButtonDisabled,
              ]}
              onPress={handleSaveProfile}
              disabled={!editData.full_name.trim() || saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <>
                  <Ionicons name="save" size={20} color="#FFF" />
                  <Text style={styles.saveButtonText}>Save Changes</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );

  const renderHeader = () => <View style={styles.header}></View>;

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.content}>{renderSkeleton()}</View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#7A2CFF"]}
            tintColor="#7A2CFF"
          />
        }
        keyboardShouldPersistTaps="handled" // Prevent keyboard from closing on tap
        keyboardDismissMode="none" // Prevent keyboard from dismissing on scroll
      >
        <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
          {/* Profile Card */}
          <View style={styles.profileCard}>
            <View style={styles.profileHeader}>
              <View style={styles.avatarContainer}>
                {profile?.avatar_url ? (
                  <Image
                    source={{ uri: profile.avatar_url }}
                    style={styles.avatar}
                  />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarText}>
                      {avatarInitials(profile?.full_name)}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.profileInfo}>
                <Text style={styles.profileName}>
                  {profile?.full_name || "Unknown"}
                </Text>
                {profile?.username && (
                  <Text style={styles.profileUsername}>
                    @{profile.username}
                  </Text>
                )}
              </View>
            </View>

            <View style={styles.infoGrid}>
              <View style={styles.infoItem}>
                <Ionicons name="mail" size={20} color="#8E8E93" />
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Email</Text>
                  <Text style={styles.infoValue} numberOfLines={1}>
                    {profile?.email || "No email"}
                  </Text>
                </View>
              </View>

              <View style={styles.infoItem}>
                <Ionicons name="call" size={20} color="#8E8E93" />
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Phone</Text>
                  <Text style={styles.infoValue}>
                    {profile?.phone || "Not set"}
                  </Text>
                </View>
              </View>

              <View style={styles.infoItem}>
                <Ionicons name="location" size={20} color="#8E8E93" />
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Location</Text>
                  <Text style={styles.infoValue} numberOfLines={1}>
                    {formatLocation(profile?.latitude, profile?.longitude)}
                  </Text>
                  {(!profile?.latitude || !profile?.longitude) && (
                    <Text style={styles.locationHint}>
                      Tap Edit Profile to set location
                    </Text>
                  )}
                </View>
              </View>
            </View>
          </View>

          {/* Location Section */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Ionicons name="map" size={24} color="#7A2CFF" />
              <Text style={styles.sectionTitle}>Location Services</Text>
            </View>

            <Text style={styles.sectionDescription}>
              Your location helps emergency services find you faster in case of
              an emergency.
            </Text>

            <TouchableOpacity
              style={[
                styles.locationButton,
                (!profile?.latitude || !profile?.longitude) &&
                  styles.locationButtonDisabled,
              ]}
              onPress={() => openInMaps(profile?.latitude, profile?.longitude)}
              disabled={!profile?.latitude || !profile?.longitude}
            >
              <Ionicons name="navigate" size={20} color="#7A2CFF" />
              <Text style={styles.locationButtonText}>
                {profile?.latitude && profile?.longitude
                  ? "View on Maps"
                  : "Location Not Set"}
              </Text>
              <Ionicons name="chevron-forward" size={20} color="#C7C7CC" />
            </TouchableOpacity>
          </View>

          {/* Account Section */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Ionicons name="settings" size={24} color="#7A2CFF" />
              <Text style={styles.sectionTitle}>Account</Text>
            </View>

            <TouchableOpacity style={styles.menuItem} onPress={openEditModal}>
              <View style={styles.menuIcon}>
                <Ionicons name="create" size={22} color="#7A2CFF" />
              </View>
              <View style={styles.menuContent}>
                <Text style={styles.menuTitle}>Edit Profile</Text>
                <Text style={styles.menuSubtitle}>
                  Update your personal information
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#C7C7CC" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.menuItem, styles.deleteMenuItem]}
              onPress={handleSignOut}
            >
              <View style={styles.menuIcon}>
                <Ionicons name="log-out" size={22} color="#FF3B30" />
              </View>
              <View style={styles.menuContent}>
                <Text style={[styles.menuTitle, styles.deleteText]}>
                  Sign Out
                </Text>
                <Text style={[styles.menuSubtitle, styles.deleteSubtitle]}>
                  Log out of your account
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#C7C7CC" />
            </TouchableOpacity>
          </View>
        </Animated.View>
      </ScrollView>

      <EditProfileModal />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F7",
  },
  backButton: {
    padding: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#000",
  },
  editButton: {
    padding: 4,
  },
  content: {
    paddingBottom: 40,
  },
  profileCard: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#F2F2F7",
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },
  avatarContainer: {
    marginRight: 16,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  avatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#7A2CFF",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontSize: 32,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 24,
    fontWeight: "700",
    color: "#000",
    marginBottom: 4,
  },
  profileUsername: {
    fontSize: 16,
    color: "#8E8E93",
  },
  infoGrid: {
    gap: 16,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#8E8E93",
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 16,
    color: "#000",
  },
  locationHint: {
    fontSize: 12,
    color: "#FF9500",
    marginTop: 2,
    fontStyle: "italic",
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#F2F2F7",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#000",
  },
  sectionDescription: {
    fontSize: 14,
    color: "#8E8E93",
    lineHeight: 20,
    marginBottom: 16,
  },
  locationButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E5EA",
  },
  locationButtonModal: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E5EA",
    marginBottom: 12,
    gap: 8,
  },
  locationButtonTextModal: {
    fontSize: 16,
    fontWeight: "600",
    color: "#7A2CFF",
  },
  locationButtonDisabled: {
    opacity: 0.6,
  },
  locationButtonText: {
    flex: 1,
    marginHorizontal: 12,
    fontSize: 16,
    fontWeight: "600",
    color: "#7A2CFF",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F7",
  },
  deleteMenuItem: {
    borderBottomWidth: 0,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F2F2F7",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  menuContent: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#000",
    marginBottom: 2,
  },
  menuSubtitle: {
    fontSize: 14,
    color: "#8E8E93",
  },
  deleteText: {
    color: "#FF3B30",
  },
  deleteSubtitle: {
    color: "#FF3B30",
    opacity: 0.8,
  },
  versionContainer: {
    alignItems: "center",
    marginTop: 24,
    marginBottom: 40,
  },
  versionText: {
    fontSize: 14,
    color: "#8E8E93",
  },
  // Skeleton Styles
  skeletonContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  skeletonHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 24,
  },
  skeletonAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#F2F2F7",
    marginRight: 16,
  },
  skeletonInfo: {
    flex: 1,
  },
  skeletonLine: {
    height: 24,
    width: "60%",
    backgroundColor: "#F2F2F7",
    borderRadius: 6,
    marginBottom: 8,
  },
  skeletonLineShort: {
    height: 16,
    width: "40%",
    backgroundColor: "#F2F2F7",
    borderRadius: 4,
    marginBottom: 4,
  },
  skeletonLineShorter: {
    height: 14,
    width: "30%",
    backgroundColor: "#F2F2F7",
    borderRadius: 4,
  },
  skeletonSection: {
    marginBottom: 16,
  },
  skeletonSectionTitle: {
    height: 20,
    width: "40%",
    backgroundColor: "#F2F2F7",
    borderRadius: 4,
    marginBottom: 12,
  },
  skeletonSectionLine: {
    height: 16,
    width: "100%",
    backgroundColor: "#F2F2F7",
    borderRadius: 4,
    marginBottom: 8,
  },
  skeletonButton: {
    height: 52,
    width: "100%",
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
    marginTop: 8,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "85%",
    minHeight: "60%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F7",
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#000",
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F2F2F7",
    justifyContent: "center",
    alignItems: "center",
  },
  modalBody: {
    padding: 20,
  },
  avatarPreview: {
    alignItems: "center",
    marginBottom: 24,
  },
  largeAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#007AFF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  largeAvatarText: {
    fontSize: 28,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  avatarHint: {
    fontSize: 14,
    color: "#8E8E93",
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#000",
  },
  textInput: {
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: "#000",
    borderWidth: 1,
    borderColor: "#E5E5EA",
  },
  coordinatesRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 8,
  },
  coordinateInput: {
    flex: 1,
  },
  coordinateLabel: {
    fontSize: 14,
    color: "#666",
    marginBottom: 4,
    marginLeft: 4,
  },
  charCounter: {
    fontSize: 12,
    color: "#8E8E93",
    textAlign: "right",
    marginTop: 4,
  },
  inputHint: {
    fontSize: 13,
    color: "#8E8E93",
    marginTop: 4,
  },
  tipsContainer: {
    backgroundColor: "#FFF8E1",
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  tipHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  tipTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FF9500",
  },
  tipItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
    gap: 8,
  },
  tipBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#FF9500",
    marginTop: 8,
  },
  tipText: {
    flex: 1,
    fontSize: 14,
    color: "#666",
    lineHeight: 20,
  },
  modalFooter: {
    flexDirection: "row",
    padding: 20,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: "#F2F2F7",
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: "#F2F2F7",
    alignItems: "center",
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#666",
  },
  saveButton: {
    flex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: "#007AFF",
    gap: 8,
  },
  saveButtonDisabled: {
    backgroundColor: "#CCC",
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FFFFFF",
  },
});
