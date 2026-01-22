import { Ionicons } from "@expo/vector-icons";
import { Audio } from "expo-av";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Keyboard,
  Linking,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { supabase } from "../../supa/supabase-client";

const { width, height } = Dimensions.get("window");

export default function ContactsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionModalVisible, setActionModalVisible] = useState(false);
  const [selectedContact, setSelectedContact] = useState(null);

  // SOS audio state
  const [sosPlaying, setSosPlaying] = useState(false);
  const [sosSound, setSosSound] = useState(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const skeletonAnim = useRef(new Animated.Value(0)).current;

  // Refs for subscription
  const subscriptionRef = useRef(null);
  const userIdRef = useRef(null);

  useEffect(() => {
    loadContacts();
    
    // Start realtime subscription
    setupRealtimeSubscription();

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

    // Cleanup function
    return () => {
      if (subscriptionRef.current) {
        console.log('Unsubscribing from realtime updates');
        supabase.removeChannel(subscriptionRef.current);
      }
    };
  }, []);

  // Setup realtime subscription
  const setupRealtimeSubscription = async () => {
    try {
      // Get current user
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) return;

      userIdRef.current = user.id;

      console.log('Setting up realtime subscription for user:', user.id);

      // Create a channel for realtime updates
      subscriptionRef.current = supabase
        .channel('emergency_contact_changes')
        .on(
          'postgres_changes',
          {
            event: '*', // Listen to all events: INSERT, UPDATE, DELETE
            schema: 'public',
            table: 'emergency_contact',
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            console.log('Realtime update received:', payload);
            handleRealtimeUpdate(payload);
          }
        )
        .subscribe((status) => {
          console.log('Subscription status:', status);
          if (status === 'SUBSCRIBED') {
            console.log('Successfully subscribed to realtime updates');
          }
        });

    } catch (error) {
      console.error('Error setting up realtime subscription:', error);
    }
  };

  // Handle realtime updates
  const handleRealtimeUpdate = (payload) => {
    console.log('Processing realtime update:', payload.eventType);
    
    switch (payload.eventType) {
      case 'INSERT':
        // Add new contact to the beginning of the list
        setContacts(prev => [payload.new, ...prev]);
        break;
      
      case 'UPDATE':
        // Update existing contact
        setContacts(prev => 
          prev.map(contact => 
            contact.id === payload.new.id ? payload.new : contact
          )
        );
        break;
      
      case 'DELETE':
        // Remove deleted contact
        setContacts(prev => 
          prev.filter(contact => contact.id !== payload.old.id)
        );
        break;
      
      default:
        console.log('Unknown event type:', payload.eventType);
    }
  };

  const handleAddContact = () => {
    router.push("/screens/Contacts/AddEditContactScreen");
  };

  const handleEditContact = (contact) => {
    router.push({
      pathname: "/screens/Contacts/AddEditContactScreen",
      params: { contact: JSON.stringify(contact) },
    });
  };

  const openActionModal = (contact) => {
    setSelectedContact(contact);
    setActionModalVisible(true);
  };

  const closeActionModal = () => {
    setActionModalVisible(false);
    setSelectedContact(null);
  };

  // Play SOS audio
  const playSos = async () => {
    try {
      setSosPlaying(true);
      const { sound } = await Audio.Sound.createAsync(
        require("../../../assets/audio/emergency-alarm-69780.mp3"),
        { shouldPlay: true, isLooping: true },
      );
      setSosSound(sound);
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status && status.didJustFinish && !status.isLooping) {
          setSosPlaying(false);
        }
      });
    } catch (e) {
      console.warn("Failed to play SOS audio", e);
      setSosPlaying(false);
      Alert.alert(
        "SOS Audio",
        "SOS audio file not found or failed to play. Please add assets/audio/sos.mp3",
      );
    }
  };

  const stopSos = async () => {
    try {
      if (sosSound) {
        await sosSound.stopAsync();
        await sosSound.unloadAsync();
        setSosSound(null);
      }
    } catch (e) {
      console.warn("Failed to stop SOS sound", e);
    }
    setSosPlaying(false);
  };

  // cleanup on unmount
  useEffect(() => {
    return () => {
      if (sosSound) {
        sosSound.unloadAsync().catch(() => {});
      }
    };
  }, [sosSound]);

  const loadContacts = async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) {
        router.replace("/screens/Login/Login");
        return;
      }

      // Store user ID for subscription
      userIdRef.current = user.id;

      const { data, error } = await supabase
        .from("emergency_contact")
        .select("id, nickname, phone_number, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setContacts(data || []);
    } catch (e) {
      console.warn("Failed to load contacts", e.message || e);
      Alert.alert("Error", "Failed to load contacts");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadContacts();
  };

  const handleDeleteContact = async () => {
    if (!selectedContact) return;

    Alert.alert(
      "Delete Contact",
      `Are you sure you want to delete ${selectedContact.nickname}?`,
      [
        { text: "Cancel", style: "cancel", onPress: closeActionModal },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const { data: userData } = await supabase.auth.getUser();
              const user = userData?.user;
              if (!user) {
                router.replace("/screens/Login/Login");
                return;
              }

              const { error } = await supabase
                .from("emergency_contact")
                .delete()
                .eq("id", selectedContact.id)
                .eq("user_id", user.id);

              if (error) throw error;

              Alert.alert("Success", "Contact deleted successfully!");
              closeActionModal();
              // Note: The realtime subscription will automatically update the list
            } catch (error) {
              console.error("Error deleting contact:", error);
              Alert.alert(
                "Error",
                "Failed to delete contact. Please try again.",
              );
            }
          },
        },
      ],
    );
  };

  const confirmCall = (number, nickname) => {
    Alert.alert(
      `Call ${nickname || "contact"}`,
      `Do you want to call ${number}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Call",
          onPress: () => Linking.openURL(`tel:${number}`).catch(console.warn),
        },
      ],
    );
  };

  const renderContact = ({ item, index }) => {
    const initials = (item.nickname || "")
      .split(" ")
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

    const colors = ["#7A2CFF", "#4ECDC4", "#45B7D1", "#96CEB4", "#FFEAA7"];
    const avatarColor = colors[index % colors.length];

    return (
      <Animated.View style={[styles.card, { opacity: fadeAnim }]}>
        <View style={styles.contactRow}>
          <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
            <Text style={styles.avatarText}>{initials || "?"}</Text>
          </View>

          <TouchableOpacity
            style={styles.contactInfo}
            onPress={() => confirmCall(item.phone_number, item.nickname)}
            activeOpacity={0.7}
          >
            <Text style={styles.name}>
              {item.nickname || "Unnamed Contact"}
            </Text>
            <Text style={styles.phone}>{item.phone_number}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.moreButton}
            onPress={() => openActionModal(item)}
          >
            <Ionicons name="ellipsis-vertical" size={20} color="#8E8E93" />
          </TouchableOpacity>
        </View>
      </Animated.View>
    );
  };

  const renderSkeleton = () => {
    const opacity = skeletonAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.3, 0.7],
    });

    return (
      <View style={styles.skeletonContainer}>
        <View style={styles.skeletonHeader}>
          <View style={styles.skeletonTitle} />
        </View>

        {[1, 2, 3].map((_, index) => (
          <Animated.View key={index} style={[styles.skeletonCard, { opacity }]}>
            <View style={styles.skeletonRow}>
              <View style={styles.skeletonAvatar} />
              <View style={styles.skeletonInfo}>
                <View style={styles.skeletonLine} />
                <View style={styles.skeletonLineShort} />
              </View>
              <View style={styles.skeletonButton} />
            </View>
          </Animated.View>
        ))}
      </View>
    );
  };

  const ActionModal = () => (
    <Modal
      animationType="fade"
      transparent={true}
      visible={actionModalVisible}
      onRequestClose={closeActionModal}
    >
      <View style={styles.actionModalOverlay}>
        {/* Background overlay that closes modal when tapped */}
        <TouchableWithoutFeedback onPress={closeActionModal}>
          <View style={styles.modalBackground} />
        </TouchableWithoutFeedback>

        <SafeAreaView style={styles.actionModalContainer}>
          <View
            style={[
              styles.actionModalContent,
              { paddingBottom: insets.bottom + 34 },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.actionModalHeader}>
              <Text style={styles.actionModalTitle}>
                {selectedContact?.nickname}
              </Text>
              <Text style={styles.actionModalSubtitle}>
                {selectedContact?.phone_number}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.actionOption}
              onPress={() => {
                closeActionModal();
                if (selectedContact) {
                  confirmCall(
                    selectedContact.phone_number,
                    selectedContact.nickname,
                  );
                }
              }}
            >
              <View
                style={[styles.actionIcon, { backgroundColor: "#34C75920" }]}
              >
                <Ionicons name="call" size={24} color="#7A2CFF" />
              </View>
              <View style={styles.actionTextContainer}>
                <Text style={styles.actionTitle}>Call Contact</Text>
                <Text style={styles.actionSubtitle}>Make a phone call</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#C7C7CC" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionOption}
              onPress={() => {
                if (selectedContact) {
                  handleEditContact(selectedContact);
                  closeActionModal();
                }
              }}
            >
              <View
                style={[styles.actionIcon, { backgroundColor: "#007AFF20" }]}
              >
                <Ionicons name="create" size={24} color="#7A2CFF" />
              </View>
              <View style={styles.actionTextContainer}>
                <Text style={styles.actionTitle}>Edit Contact</Text>
                <Text style={styles.actionSubtitle}>Change name or number</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#C7C7CC" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionOption, styles.deleteOption]}
              onPress={handleDeleteContact}
            >
              <View
                style={[styles.actionIcon, { backgroundColor: "#FF3B3020" }]}
              >
                <Ionicons name="trash" size={24} color="#FF3B30" />
              </View>
              <View style={styles.actionTextContainer}>
                <Text style={[styles.actionTitle, styles.deleteText]}>
                  Delete Contact
                </Text>
                <Text style={[styles.actionSubtitle, styles.deleteSubtitle]}>
                  Remove from emergency contacts
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#C7C7CC" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelActionButton}
              onPress={closeActionModal}
            >
              <Text style={styles.cancelActionButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TouchableOpacity
              style={styles.addButton}
              onPress={handleAddContact}
              disabled={true}
            >
              <Ionicons name="add" size={24} color="#E5E5EA" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.sosButton} onPress={playSos}>
              <Text style={styles.sosButtonText}>SOS</Text>
            </TouchableOpacity>
          </View>
        </View>
        {renderSkeleton()}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { paddingTop: 4}]}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={{ flex: 1 }}>
          <View style={styles.header}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <TouchableOpacity style={styles.sosButton} onPress={playSos}>
                <Text style={styles.sosButtonText}>SOS</Text>
              </TouchableOpacity>
            </View>
          </View>
          {contacts.length === 0 ? (
            <View style={styles.centerContainer}>
              <View style={styles.emptyIconContainer}>
                <Ionicons name="people" size={80} color="#E5E5EA" />
              </View>
              <Text style={styles.emptyTitle}>No Contacts Yet</Text>
              <Text style={styles.emptySubtitle}>
                Add your emergency contacts to quickly call them when needed
              </Text>
              <TouchableOpacity
                style={styles.emptyButton}
                onPress={handleAddContact}
              >
                <Ionicons name="add" size={20} color="#FFF" />
                <Text style={styles.emptyButtonText}>Add First Contact</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={contacts}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderContact}
              contentContainerStyle={[
                styles.list,
                { paddingBottom: insets.bottom + 20 },
              ]}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  colors={["#7A2CFF"]}
                  tintColor="#7A2CFF"
                />
              }
              ListHeaderComponent={
                <View style={styles.listHeader}>
                  <Text style={styles.sectionTitle}>
                    {contacts.length} Contact{contacts.length !== 1 ? "s" : ""}
                  </Text>
                  <TouchableOpacity
                    style={styles.addFloatingButton}
                    onPress={handleAddContact}
                  >
                    <Ionicons name="add" size={20} color="#7A2CFF" />
                    <Text style={styles.addFloatingText}>Add New</Text>
                  </TouchableOpacity>
                </View>
              }
            />
          )}
        </View>
      </TouchableWithoutFeedback>

      {/* SOS playing modal */}
      <Modal visible={sosPlaying} transparent animationType="fade">
        <SafeAreaView style={styles.sosOverlay}>
          <View style={styles.sosPanel}>
            <Text style={styles.sosTitle}>SOS Playing</Text>
            <Text style={styles.sosSubtitle}>Emergency audio is playing</Text>
            <TouchableOpacity style={styles.stopSosButton} onPress={stopSos}>
              <Text style={styles.stopSosButtonText}>Stop</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
      <ActionModal />
    </SafeAreaView>
  );
}

// Keep all the existing styles from your original code
// (They remain exactly the same, just remove modal-related styles if you want)
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: "#8E8E93",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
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
  addButton: {
    padding: 8,
  },
  list: {
    paddingBottom: 20,
  },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#000",
  },
  addFloatingButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F2F2F7",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  addFloatingText: {
    fontSize: 14,
    color: "#7A2CFF",
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#F2F2F7",
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  contactInfo: {
    flex: 1,
    paddingVertical: 8,
  },
  name: {
    fontSize: 16,
    fontWeight: "700",
    color: "#000",
    marginBottom: 4,
  },
  phone: {
    fontSize: 14,
    color: "#8E8E93",
  },
  moreButton: {
    padding: 8,
    marginLeft: 8,
  },
  // Action Modal Styles
  actionModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  actionModalContainer: {
    flex: 1,
    justifyContent: "flex-end",
  },
  actionModalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  actionModalHeader: {
    alignItems: "center",
    paddingVertical: 24,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F7",
  },
  actionModalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#000",
    marginBottom: 4,
  },
  actionModalSubtitle: {
    fontSize: 16,
    color: "#8E8E93",
  },
  actionOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F7",
  },
  deleteOption: {
    borderBottomWidth: 0,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  actionTextContainer: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#000",
    marginBottom: 2,
  },
  actionSubtitle: {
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
  cancelActionButton: {
    marginTop: 16,
    marginHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
    alignItems: "center",
  },
  cancelActionButtonText: {
    fontSize: 17,
    fontWeight: "600",
    color: "#7A2CFF",
  },
  emptyIconContainer: {
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#000",
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: "#8E8E93",
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 20,
  },
  emptyButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#7A2CFF",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  emptyButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  // Skeleton Styles
  skeletonContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  skeletonHeader: {
    marginBottom: 20,
  },
  skeletonTitle: {
    width: 180,
    height: 28,
    backgroundColor: "#F2F2F7",
    borderRadius: 8,
  },
  skeletonCard: {
    backgroundColor: "#FFFFFF",
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#F2F2F7",
  },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  skeletonAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#F2F2F7",
    marginRight: 16,
  },
  skeletonInfo: {
    flex: 1,
  },
  skeletonLine: {
    height: 16,
    width: "70%",
    backgroundColor: "#F2F2F7",
    borderRadius: 4,
    marginBottom: 8,
  },
  skeletonLineShort: {
    height: 12,
    width: "40%",
    backgroundColor: "#F2F2F7",
    borderRadius: 4,
  },
  skeletonButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#F2F2F7",
  },
  modalBackground: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sosButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#FF3B30",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  sosButtonText: {
    color: "#FFF",
    fontWeight: "700",
    fontSize: 14,
  },
  sosOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  sosPanel: {
    width: "80%",
    backgroundColor: "#FFF",
    padding: 24,
    borderRadius: 16,
    alignItems: "center",
  },
  sosTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#000",
    marginBottom: 8,
  },
  sosSubtitle: {
    fontSize: 14,
    color: "#8E8E93",
    marginBottom: 16,
    textAlign: "center",
  },
  stopSosButton: {
    backgroundColor: "#FF3B30",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  stopSosButtonText: {
    color: "#FFF",
    fontWeight: "700",
  },
});