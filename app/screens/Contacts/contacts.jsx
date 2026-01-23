import { Ionicons } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import * as SMS from "expo-sms";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Linking,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { supabase } from "../../supa/supabase-client";

const { width } = Dimensions.get("window");

export default function ContactsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionModalVisible, setActionModalVisible] = useState(false);
  const [selectedContact, setSelectedContact] = useState(null);

  // SOS state
  const [sosPlaying, setSosPlaying] = useState(false);
  const [sosSound, setSosSound] = useState(null);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const skeletonAnim = useRef(new Animated.Value(0)).current;
  const sosPulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    loadContacts();
    setupRealtimeSubscription();

    // Pulse SOS button
    Animated.loop(
      Animated.sequence([
        Animated.timing(sosPulse, {
          toValue: 1.1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(sosPulse, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
    ).start();

    // Skeleton shimmer
    Animated.loop(
      Animated.sequence([
        Animated.timing(skeletonAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(skeletonAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, []);

  const setupRealtimeSubscription = async () => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) return;

    supabase
      .channel("emergency_contact_changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "emergency_contact",
          filter: `user_id=eq.${userData.user.id}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT")
            setContacts((prev) => [payload.new, ...prev]);
          if (payload.eventType === "UPDATE")
            setContacts((prev) =>
              prev.map((c) => (c.id === payload.new.id ? payload.new : c)),
            );
          if (payload.eventType === "DELETE")
            setContacts((prev) => prev.filter((c) => c.id !== payload.old.id));
        },
      )
      .subscribe();
  };

  const loadContacts = async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) {
        router.replace("/screens/Login/Login");
        return;
      }

      const { data, error } = await supabase
        .from("emergency_contact")
        .select("*")
        .eq("user_id", userData.user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setContacts(data || []);
    } catch (e) {
      Alert.alert("Error", "Failed to sync contacts");
    } finally {
      setLoading(false);
      setRefreshing(false);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }).start();
    }
  };

  const handleSOS = async () => {
    setSosPlaying(true);
    try {
      const { sound } = await Audio.Sound.createAsync(
        require("../../../assets/audio/emergency-alarm-69780.mp3"),
        { shouldPlay: true, isLooping: true },
      );
      setSosSound(sound);

      // Trigger SMS
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        let loc = await Location.getCurrentPositionAsync({});
        const msg = `SOS! I need help. My location: http://maps.google.com/?q=${loc.coords.latitude},${loc.coords.longitude}`;
        const recipients = contacts.map((c) => c.phone_number);
        if (recipients.length > 0) await SMS.sendSMSAsync(recipients, msg);
      }
    } catch (e) {
      console.log("SOS Error:", e);
    }
  };

  const stopSos = async () => {
    if (sosSound) {
      await sosSound.stopAsync();
      await sosSound.unloadAsync();
    }
    setSosPlaying(false);
  };

  const renderContact = ({ item, index }) => {
    const initials = item.nickname
      .split(" ")
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

    return (
      <Animated.View style={[styles.card, { opacity: fadeAnim }]}>
        <View style={styles.contactRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>

          <View style={styles.contactInfo}>
            <Text style={styles.name}>{item.nickname}</Text>
            <Text style={styles.phone}>{item.phone_number}</Text>
          </View>

          <View style={styles.cardActions}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => Linking.openURL(`tel:${item.phone_number}`)}
            >
              <Ionicons name="call" size={20} color="#7A2CFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => {
                setSelectedContact(item);
                setActionModalVisible(true);
              }}
            >
              <Ionicons name="ellipsis-horizontal" size={20} color="#8E8E93" />
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>
    );
  };

  // --- SKELETON COMPONENT ---
  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.skeletonHeaderBtn} />
          <View style={styles.skeletonHeaderBtn} />
        </View>
        <View style={{ padding: 24 }}>
          {[1, 2, 3].map((i) => (
            <Animated.View
              key={i}
              style={[styles.skeletonCard, { opacity: skeletonAnim }]}
            />
          ))}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Emergency</Text>
        <View style={styles.headerRight}>
          <Animated.View style={{ transform: [{ scale: sosPulse }] }}>
            <TouchableOpacity style={styles.sosButton} onPress={handleSOS}>
              <Text style={styles.sosButtonText}>SOS</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </View>

      {contacts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIllustration}>
            <Ionicons
              name="shield-checkmark-outline"
              size={80}
              color="#E5E5EA"
            />
          </View>
          <Text style={styles.emptyTitle}>Secure Your Safety</Text>
          <Text style={styles.emptySubtitle}>
            Add trusted contacts to notify them instantly during emergencies.
          </Text>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() =>
              router.push("/screens/Contacts/AddEditContactScreen")
            }
          >
            <Ionicons name="add" size={22} color="#FFF" />
            <Text style={styles.primaryButtonText}>Add Contact</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={contacts}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderContact}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={loadContacts}
              tintColor="#7A2CFF"
            />
          }
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <Text style={styles.listHeaderText}>
                {contacts.length} Trusted People
              </Text>
              <TouchableOpacity
                onPress={() =>
                  router.push("/screens/Contacts/AddEditContactScreen")
                }
              >
                <Text style={styles.addText}>+ Add New</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* SOS MODAL */}
      <Modal visible={sosPlaying} transparent animationType="slide">
        <View style={styles.sosOverlay}>
          <View style={styles.sosPanel}>
            <View style={styles.sosAlertCircle}>
              <Ionicons name="alert-active" size={50} color="#FFF" />
            </View>
            <Text style={styles.sosPanelTitle}>SOS ALERT ACTIVE</Text>
            <Text style={styles.sosPanelSubtitle}>
              Sending location and playing alarm...
            </Text>
            <TouchableOpacity style={styles.stopButton} onPress={stopSos}>
              <Text style={styles.stopButtonText}>STOP ALARM</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ACTION MODAL */}
      <Modal
        visible={actionModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setActionModalVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setActionModalVisible(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.actionSheet}>
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>{selectedContact?.nickname}</Text>

              <TouchableOpacity
                style={styles.sheetOption}
                onPress={() => {
                  setActionModalVisible(false);
                  router.push({
                    pathname: "/screens/Contacts/AddEditContactScreen",
                    params: { contact: JSON.stringify(selectedContact) },
                  });
                }}
              >
                <Ionicons name="create-outline" size={22} color="#1A1A1A" />
                <Text style={styles.sheetOptionText}>Edit Information</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.sheetOption, { borderBottomWidth: 0 }]}
                onPress={() => {
                  setActionModalVisible(false); /* Add Delete Logic Here */
                }}
              >
                <Ionicons name="trash-outline" size={22} color="#FF3B30" />
                <Text style={[styles.sheetOptionText, { color: "#FF3B30" }]}>
                  Remove Contact
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8F9FE" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingVertical: 15,
    backgroundColor: "#FFF",
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#1A1A1A",
    letterSpacing: -0.5,
  },
  sosButton: {
    backgroundColor: "#FF3B30",
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 12,
    shadowColor: "#FF3B30",
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 5,
  },
  sosButtonText: { color: "#FFF", fontWeight: "900", fontSize: 14 },
  listContent: { padding: 24 },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
    alignItems: "center",
  },
  listHeaderText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#8E8E93",
    letterSpacing: 1,
  },
  addText: { color: "#7A2CFF", fontWeight: "700" },
  card: {
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 3,
  },
  contactRow: { flexDirection: "row", alignItems: "center" },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: "#7A2CFF",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: { color: "#FFF", fontWeight: "bold", fontSize: 18 },
  contactInfo: { flex: 1, marginLeft: 16 },
  name: { fontSize: 17, fontWeight: "700", color: "#1A1A1A", marginBottom: 2 },
  phone: { fontSize: 14, color: "#8E8E93", fontWeight: "500" },
  cardActions: { flexDirection: "row", gap: 8 },
  iconButton: { padding: 10, backgroundColor: "#F2F2F7", borderRadius: 12 },

  // Empty State
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1A1A1A",
    marginTop: 20,
  },
  emptySubtitle: {
    textAlign: "center",
    color: "#8E8E93",
    marginTop: 10,
    lineHeight: 22,
  },
  primaryButton: {
    flexDirection: "row",
    backgroundColor: "#7A2CFF",
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 20,
    marginTop: 30,
    alignItems: "center",
    gap: 8,
  },
  primaryButtonText: { color: "#FFF", fontWeight: "700", fontSize: 16 },

  // Modals
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  actionSheet: {
    backgroundColor: "#FFF",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
    paddingBottom: 40,
  },
  sheetHandle: {
    width: 40,
    height: 5,
    backgroundColor: "#E5E5EA",
    borderRadius: 10,
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 25,
  },
  sheetOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F7",
    gap: 15,
  },
  sheetOptionText: { fontSize: 16, fontWeight: "600", color: "#1A1A1A" },

  sosOverlay: {
    flex: 1,
    backgroundColor: "rgba(255, 59, 48, 0.95)",
    justifyContent: "center",
    alignItems: "center",
  },
  sosPanel: { alignItems: "center", padding: 30 },
  sosAlertCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  sosPanelTitle: { color: "#FFF", fontSize: 24, fontWeight: "900" },
  sosPanelSubtitle: { color: "#FFF", opacity: 0.8, marginTop: 10 },
  stopButton: {
    backgroundColor: "#FFF",
    paddingHorizontal: 40,
    paddingVertical: 18,
    borderRadius: 20,
    marginTop: 40,
  },
  stopButtonText: { color: "#FF3B30", fontWeight: "900", fontSize: 16 },

  // Skeletons
  skeletonHeaderBtn: {
    width: 80,
    height: 35,
    backgroundColor: "#E1E1E1",
    borderRadius: 10,
  },
  skeletonCard: {
    height: 90,
    backgroundColor: "#E1E1E1",
    borderRadius: 24,
    marginBottom: 16,
  },
});
