import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
    Alert,
    Keyboard,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../supa/supabase-client";

export default function AddEditContactScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();

  // Parse the contact data once and store it in state
  const [initialContactData, setInitialContactData] = useState(null);
  const isEdit = !!params.contact;

  const [formData, setFormData] = useState({
    nickname: "",
    phone_number: "",
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Parse contact data only once when component mounts or params.contact changes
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
  }, [params.contact]); // Only depend on params.contact

  const handleSave = async () => {
    Keyboard.dismiss();

    if (!formData.nickname.trim() || !formData.phone_number.trim()) {
      Alert.alert(
        "Missing Information",
        "Please fill in both nickname and phone number",
      );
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

      if (isEdit && initialContactData) {
        // Update existing contact
        const { error } = await supabase
          .from("emergency_contact")
          .update({
            nickname: formData.nickname.trim(),
            phone_number: formData.phone_number.trim(),
          })
          .eq("id", initialContactData.id)
          .eq("user_id", user.id);

        if (error) throw error;

        // Show success and go back
        Alert.alert("Success", "Contact updated successfully!", [
          { text: "OK", onPress: () => router.push("/screens/Contacts/contacts") },
        ]);
      } else {
        // Add new contact
        const { error } = await supabase.from("emergency_contact").insert({
          nickname: formData.nickname.trim(),
          phone_number: formData.phone_number.trim(),
          user_id: user.id,
        });

        if (error) throw error;

        // Show success and go back
        Alert.alert("Success", "Contact added successfully!", [
          { text: "OK", onPress: () => router.back() },
        ]);
      }
    } catch (error) {
      console.error("Error saving contact:", error);
      Alert.alert(
        "Error",
        `Failed to ${isEdit ? "update" : "add"} contact. Please try again.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = () => {
    if (!initialContactData) return;

    Alert.alert(
      "Delete Contact",
      `Are you sure you want to delete ${initialContactData.nickname}?`,
      [
        { text: "Cancel", style: "cancel" },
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
                .eq("id", initialContactData.id)
                .eq("user_id", user.id);

              if (error) throw error;

              Alert.alert("Success", "Contact deleted successfully!", [
                { text: "OK", onPress: () => router.back() },
              ]);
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

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isEdit ? "Edit Contact" : "Add Contact"}
        </Text>
        <View style={{ width: 40 }} /> {/* Spacer for alignment */}
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.avatarPreview}>
          <View style={styles.largeAvatar}>
            <Text style={styles.largeAvatarText}>
              {formData.nickname
                ? formData.nickname
                    .split(" ")
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()
                : "?"}
            </Text>
          </View>
          <Text style={styles.avatarHint}>
            {formData.nickname || "Contact Avatar"}
          </Text>
        </View>

        <View style={styles.inputGroup}>
          <View style={styles.inputLabelRow}>
            <Ionicons name="person" size={20} color="#7A2CFF" />
            <Text style={styles.inputLabel}>Nickname</Text>
          </View>
          <TextInput
            style={styles.textInput}
            value={formData.nickname}
            onChangeText={(text) =>
              setFormData((prev) => ({ ...prev, nickname: text }))
            }
            placeholder="e.g., Mom, Dad, John"
            placeholderTextColor="#999"
            maxLength={30}
            autoCorrect={false}
            autoCapitalize="words"
            returnKeyType="next"
          />
          <Text style={styles.charCounter}>{formData.nickname.length}/30</Text>
        </View>

        <View style={styles.inputGroup}>
          <View style={styles.inputLabelRow}>
            <Ionicons name="call" size={20} color="#7A2CFF" />
            <Text style={styles.inputLabel}>Phone Number</Text>
          </View>
          <TextInput
            style={styles.textInput}
            value={formData.phone_number}
            onChangeText={(text) =>
              setFormData((prev) => ({ ...prev, phone_number: text }))
            }
            placeholder="e.g., +1 (555) 123-4567"
            placeholderTextColor="#999"
            keyboardType="phone-pad"
            maxLength={20}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={handleSave}
          />
          <Text style={styles.inputHint}>
            Enter the phone number with country code
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {isEdit && (
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={handleDelete}
            disabled={loading}
          >
            <Ionicons name="trash" size={20} color="#FF3B30" />
            <Text style={styles.deleteButtonText}>Delete Contact</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[
            styles.saveButton,
            (!formData.nickname.trim() || !formData.phone_number.trim()) &&
              styles.saveButtonDisabled,
          ]}
          onPress={handleSave}
          disabled={
            !formData.nickname.trim() ||
            !formData.phone_number.trim() ||
            loading
          }
        >
          {loading ? (
            <Text style={styles.saveButtonText}>Saving...</Text>
          ) : (
            <>
              <Ionicons
                name={isEdit ? "refresh" : "save"}
                size={20}
                color="#FFF"
              />
              <Text style={styles.saveButtonText}>
                {isEdit ? "Update Contact" : "Save Contact"}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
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
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F7",
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#000",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 100, // Extra padding for bottom button
  },
  avatarPreview: {
    alignItems: "center",
    marginBottom: 24,
    marginTop: 20,
  },
  largeAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#7A2CFF",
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
  footer: {
    padding: 20,
    paddingBottom: 34,
    borderTopWidth: 1,
    borderTopColor: "#F2F2F7",
    backgroundColor: "#FFFFFF",
  },
  saveButton: {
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
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: "#FF3B3020",
    gap: 8,
    marginBottom: 12,
  },
  deleteButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FF3B30",
  },
});
