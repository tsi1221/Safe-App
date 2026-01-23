import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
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
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [editData, setEditData] = useState({
    full_name: "",
    phone: "",
    latitude: "",
    longitude: "",
  });

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const modalAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadProfile();
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, []);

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

      setProfile(data || {});
    } catch (e) {
      console.warn("Failed to load profile", e.message || e);
      Alert.alert("Error", "Failed to load profile");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const openEditModal = async () => {
    if (!profile) return;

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
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Denied",
          "Location permission is required. Please enable it in settings.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ],
        );
        return null;
      }

      let location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        timeout: 10000,
      });

      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };
    } catch (error) {
      console.error("Error getting location:", error);
      Alert.alert("Location Error", "Unable to get your current location.");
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
    });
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
      Alert.alert("Error", "Failed to update profile.");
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

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#7A2CFF" />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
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
      >
        <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
          {/* Profile Card */}
          <View style={styles.profileCard}>
            <View style={styles.profileHeader}>
              <TouchableOpacity
                style={styles.avatarContainer}
                disabled={uploadingAvatar}
              >
                {uploadingAvatar ? (
                  <View
                    style={[styles.avatarPlaceholder, styles.avatarLoading]}
                  >
                    <ActivityIndicator color="#FFF" />
                  </View>
                ) : profile?.avatar_url ? (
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
               
               
              </TouchableOpacity>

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
              <Text style={styles.sectionTitle}>Profile</Text>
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

      {/* Edit Profile Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={closeModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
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
            >
              <View style={styles.avatarPreview}>
                <TouchableOpacity style={styles.avatarUploadContainer}>
                  {uploadingAvatar ? (
                    <View style={styles.avatarLoading}>
                      <ActivityIndicator color="#7A2CFF" size="large" />
                    </View>
                  ) : profile?.avatar_url ? (
                    <Image
                      source={{ uri: profile.avatar_url }}
                      style={styles.largeAvatar}
                    />
                  ) : (
                    <View style={styles.largeAvatarPlaceholder}>
                      <Text style={styles.largeAvatarText}>
                        {avatarInitials(profile?.full_name)}
                      </Text>
                    </View>
                  )}
                 
                </TouchableOpacity>
                <Text style={styles.avatarHint}>
                  Tap to change profile picture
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
                  placeholder="Enter your full name"
                  placeholderTextColor="#999"
                  maxLength={50}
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
                  placeholder="e.g., +1 (555) 123-4567"
                  placeholderTextColor="#999"
                  keyboardType="phone-pad"
                  maxLength={20}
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
                      placeholder="e.g., 37.7749"
                      placeholderTextColor="#999"
                      keyboardType="numbers-and-punctuation"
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
                      placeholder="e.g., -122.4194"
                      placeholderTextColor="#999"
                      keyboardType="numbers-and-punctuation"
                    />
                  </View>
                </View>
                <Text style={styles.inputHint}>
                  Optional: Set your default location for emergency services
                </Text>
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
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: "#7A2CFF",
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
    position: "relative",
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
  avatarLoading: {
    backgroundColor: "#F0E6FF",
  },
  avatarText: {
    fontSize: 32,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  avatarEditIcon: {
    position: "absolute",
    bottom: 0,
    right: 0,
    backgroundColor: "#7A2CFF",
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#FFF",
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
    marginBottom: 8,
  },
  uploadHintButton: {
    alignSelf: "flex-start",
  },
  uploadHintText: {
    fontSize: 14,
    color: "#7A2CFF",
    fontWeight: "600",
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
  testButton: {
    backgroundColor: "#FF6B6B",
    padding: 12,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  testButtonText: {
    color: "#FFF",
    fontWeight: "600",
    fontSize: 14,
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
  avatarUploadContainer: {
    position: "relative",
    marginBottom: 8,
  },
  largeAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  largeAvatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#7A2CFF",
    justifyContent: "center",
    alignItems: "center",
  },
  largeAvatarText: {
    fontSize: 36,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  avatarEditBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    backgroundColor: "#7A2CFF",
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#FFF",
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
    backgroundColor: "#7A2CFF",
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
