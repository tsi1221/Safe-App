import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  FlatList,
  Image,
  Linking,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../supa/supabase-client";
const { width, height } = Dimensions.get("window");

// Refined Professional Palette
const THEME = {
  primary: "#7A2CFF",
  police: "#7A2CFF",
  ambulance: "#7A2CFF",
  background: "#F8F9FE",
  surface: "#FFFFFF",
  text: "#1A1D2E",
  textSecondary: "#6E7191",
  border: "#EFF0F6",
  accentPurple: "#F4EFFF",
};

export default function App() {
  const router = useRouter();
  const [fullName, setFullName] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedService, setSelectedService] = useState(null);
  const [emergencyServices, setEmergencyServices] = useState([]);
  const [loading, setLoading] = useState(false);

  const slideAnim = useRef(new Animated.Value(height)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let mounted = true;
    async function loadUser() {
      try {
        const { data: userData } = await supabase.auth.getUser();
        const user = userData?.user;
        if (!user) {
          router.replace("/screens/welcome/welcome");
          return;
        }
        const { data } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .single();
        if (mounted) setFullName(data?.full_name ?? user.email ?? null);
      } catch (e) {
        console.warn("Failed loading user", e);
      }
    }
    loadUser();
    return () => {
      mounted = false;
    };
  }, []);
  const getUserLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      throw new Error("Location permission denied");
    }

    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
    };
  };

  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const toRad = (value) => (value * Math.PI) / 180;
    const R = 6371; // km

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const openServiceModal = async (serviceType) => {
    setSelectedService(serviceType);
    setLoading(true);
    setModalVisible(true);

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 65,
        friction: 11,
        useNativeDriver: true,
      }),
    ]).start();

    try {
      // 1️⃣ Get user location
      const userLocation = await getUserLocation();

      // 2️⃣ Fetch services by type
      const { data, error } = await supabase
        .from("emergency_service")
        .select("*")
        .eq("service_type", serviceType);

      if (error) throw error;

      // 3️⃣ Calculate distance + filter
      const nearbyServices = data
        .map((service) => ({
          ...service,
          distance: calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            service.latitude,
            service.longitude,
          ),
        }))
        .filter((service) => service.distance <= 25) // 5km radius
        .sort((a, b) => a.distance - b.distance);

      setEmergencyServices(nearbyServices);
    } catch (e) {
      console.warn("Failed loading services", e);
    } finally {
      setLoading(false);
    }
  };

  const closeModal = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: height,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setModalVisible(false);
      setEmergencyServices([]);
      setSelectedService(null);
    });
  };

  const makeCall = (phoneNumber) => Linking.openURL(`tel:${phoneNumber}`);

  const getServiceTheme = () => {
    return selectedService === "police"
      ? { color: THEME.police, gradient: ["#7A2CFF", "#7A2CFF"] }
      : { color: THEME.ambulance, gradient: ["#7A2CFF", "#7A2CFF"] };
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header Image Section */}
          <View style={styles.headerContainer}>
            <View style={styles.imageCard}>
              <Image
                source={require("../../assets/images/Gemini_Generated_Image_e68ut4e68ut4e68u.png")}
                style={styles.topImage}
              />
              <LinearGradient
                colors={["rgba(0,0,0,0.1)", "rgba(0,0,0,0.4)"]}
                style={styles.imageOverlay}
              />
            </View>
            <View style={styles.welcomeTextContainer}>
              <Text style={styles.helloText}>
                Hello, {fullName?.split(" ")[0] || "Friend"}
              </Text>
              <Text style={styles.subText}>
                Are you feeling <Text style={styles.dangerText}>unsafe?</Text>
              </Text>
            </View>
          </View>

          {/* Emergency Section */}
          <Text style={styles.sectionTitle}>Emergency Services</Text>
          <View style={styles.servicesRow}>
            <TouchableOpacity
              onPress={() => openServiceModal("police")}
              activeOpacity={0.85}
              style={styles.cardWrapper}
            >
              <LinearGradient
                colors={["#7A2CFF", "#7A2CFF"]}
                style={styles.serviceCard}
              >
                <View style={styles.glassCircle}>
                  <Ionicons name="shield-checkmark" size={26} color="white" />
                </View>
                <Text style={styles.cardTitle}>Police</Text>
                <Text style={styles.cardSub}>Help is nearby</Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => openServiceModal("ambulance")}
              activeOpacity={0.85}
              style={styles.cardWrapper}
            >
              <LinearGradient
                colors={["#7A2CFF", "#7A2CFF"]}
                style={styles.serviceCard}
              >
                <View style={styles.glassCircle}>
                  <Ionicons name="medkit" size={26} color="white" />
                </View>
                <Text style={styles.cardTitle}>Ambulance</Text>
                <Text style={styles.cardSub}>Medical aid</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* Toolkit Grid */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Safety Toolkit</Text>
          </View>

          <View style={styles.featuresGrid}>
            <Feature
              icon="people"
              label="Contacts"
              route="screens/Contacts/contacts"
            />
            <Feature
              icon="map"
              label="Conditions"
              route="screens/Conditions/conditions"
            />
            <Feature
              icon="chatbubbles"
              label="Forum"
              route="screens/Forum/forum"
            />
            <Feature
              icon="person"
              label="Account"
              route="screens/Settings/settings"
            />
            <Feature
              icon="eye"
              label="Incidents"
              route="screens/ViewIncident/viewIncident"
            />
            <Feature
              icon="warning"
              label="Report"
              route="screens/ReportIncident/reportIncident"
            />
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>

      {/* Modern Bottom Sheet */}
      <Modal
        transparent
        visible={modalVisible}
        onRequestClose={closeModal}
        animationType="none"
      >
        <Animated.View style={[styles.modalOverlay, { opacity: fadeAnim }]}>
          <TouchableOpacity style={{ flex: 1 }} onPress={closeModal} />
          <Animated.View
            style={[
              styles.modalContainer,
              { transform: [{ translateY: slideAnim }] },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeaderRow}>
              <Text
                style={[styles.modalTitle, { color: getServiceTheme().color }]}
              >
                {selectedService === "police"
                  ? "Police Stations"
                  : "Medical Services"}
              </Text>
              <TouchableOpacity
                onPress={closeModal}
                style={styles.modalCloseCircle}
              >
                <Ionicons name="close" size={20} color={THEME.textSecondary} />
              </TouchableOpacity>
            </View>

            {loading ? (
              <View style={styles.loadingContainer}>
                <Text style={styles.loadingText}>Locating nearest help...</Text>
              </View>
            ) : (
              <FlatList
                data={emergencyServices}
                keyExtractor={(item) => item.id.toString()}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.serviceItem}
                    onPress={() => makeCall(item.phone_number)}
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.serviceIconContainer,
                        { backgroundColor: getServiceTheme().color + "10" },
                      ]}
                    >
                      <Ionicons
                        name={
                          selectedService === "police" ? "shield" : "medical"
                        }
                        size={22}
                        color={getServiceTheme().color}
                      />
                    </View>
                    <View style={styles.serviceInfo}>
                      <Text style={styles.serviceLocation}>
                        {item.service_name}
                      </Text>
                      <Text style={styles.servicePhone}>
                        {item.phone_number}
                      </Text>
                    </View>
                    <LinearGradient
                      colors={getServiceTheme().gradient}
                      style={styles.callButton}
                    >
                      <Ionicons name="call" size={18} color="white" />
                    </LinearGradient>
                  </TouchableOpacity>
                )}
                contentContainerStyle={styles.servicesList}
                ListEmptyComponent={
                  <Text style={styles.emptyText}>
                    No services found in this area.
                  </Text>
                }
              />
            )}
          </Animated.View>
        </Animated.View>
      </Modal>
    </View>
  );
}

function Feature({ icon, label, route }) {
  const router = useRouter();
  return (
    <TouchableOpacity
      style={styles.featureCard}
      activeOpacity={0.7}
      onPress={() => route && router.push(route)}
    >
      <View style={styles.featureIconCont}>
        <Ionicons name={icon} size={22} color={THEME.primary} />
      </View>
      <Text numberOfLines={1} style={styles.featureText}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background },
  scrollContent: { paddingHorizontal: 20, paddingTop: 50 },
  headerContainer: { marginBottom: 50 },
  imageCard: {
    height: 250,
    borderRadius: 28,
    borderColor: THEME.primary + "33",
    borderWidth: 1,
    overflow: "hidden",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
      },
      android: { elevation: 8 },
    }),
  },
  topImage: { width: "100%", height: "100%" },
  imageOverlay: { ...StyleSheet.absoluteFillObject },
  welcomeTextContainer: { marginTop: -50, paddingHorizontal: 20 },
  helloText: {
    fontSize: 28,
    fontWeight: "900",
    color: THEME.surface,
    letterSpacing: -0.5,
    textShadowColor: "rgba(0,0,0,0.2)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  subText: {
    fontSize: 17,
    color: THEME.text,
    marginTop: 8,
    fontWeight: "500",
    backgroundColor: THEME.surface,
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  dangerText: { color: THEME.ambulance, fontWeight: "800" },
  sectionTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: THEME.text,
    marginBottom: 16,
    letterSpacing: -0.3,
  },
  servicesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 32,
  },
  cardWrapper: {
    width: "47%",
    borderRadius: 24,
    ...Platform.select({
      ios: {
        shadowColor: "#2C52FF",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.2,
        shadowRadius: 15,
      },
      android: { elevation: 10 },
    }),
  },
  serviceCard: {
    padding: 20,
    borderRadius: 24,
    height: 160,
    justifyContent: "center",
  },
  glassCircle: {
    width: 50,
    height: 50,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.25)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  cardTitle: { color: "white", fontSize: 19, fontWeight: "800" },
  cardSub: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 12,
    marginTop: 4,
    fontWeight: "500",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  viewAll: { color: THEME.primary, fontWeight: "700", fontSize: 14 },
  featuresGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  featureCard: {
    width: "31%",
    backgroundColor: THEME.surface,
    borderRadius: 22,
    paddingVertical: 20,
    alignItems: "center",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  featureIconCont: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: THEME.accentPurple,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  featureText: { fontSize: 13, fontWeight: "700", color: THEME.textSecondary },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(26, 29, 46, 0.6)",
    justifyContent: "flex-end",
  },
  modalContainer: {
    backgroundColor: THEME.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 24,
    height: height * 0.75,
  },
  modalHandle: {
    width: 36,
    height: 4,
    backgroundColor: THEME.border,
    borderRadius: 10,
    alignSelf: "center",
    marginTop: 12,
  },
  modalHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginVertical: 24,
  },
  modalTitle: { fontSize: 22, fontWeight: "900", letterSpacing: -0.5 },
  modalCloseCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.background,
    justifyContent: "center",
    alignItems: "center",
  },
  serviceItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.background,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  serviceIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  serviceInfo: { flex: 1 },
  serviceLocation: { fontSize: 16, fontWeight: "800", color: THEME.text },
  servicePhone: { fontSize: 14, color: THEME.textSecondary, marginTop: 3 },
  callButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { color: THEME.textSecondary, fontWeight: "500" },
  emptyText: { textAlign: "center", marginTop: 40, color: THEME.textSecondary },
  servicesList: { paddingBottom: 40 },
});
