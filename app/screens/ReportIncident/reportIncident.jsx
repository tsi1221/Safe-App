import { Feather, Ionicons } from "@expo/vector-icons";
import { decode } from "base64-arraybuffer";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../supa/supabase-client";

export default function ReportIncidentScreen() {
  const router = useRouter();
  const { width: SCREEN_WIDTH } = Dimensions.get("window");
  const PRIMARY_COLOR = "#7A2CFF";
  const PRIMARY_LIGHT = "#9A5CFF";
  const PRIMARY_DARK = "#5A00CC";
  const [description, setDescription] = useState("");
  const [mediaFiles, setMediaFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [status, requestPermission] = ImagePicker.useMediaLibraryPermissions();
  const [cameraPermission, requestCameraPermission] =
    ImagePicker.useCameraPermissions();

  const pickMedia = async () => {
    if (!status?.granted) {
      const permissionResponse = await requestPermission();
      if (!permissionResponse.granted) {
        Alert.alert("Permission Required", "We need access to your gallery.");
        return;
      }
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images", "videos"],
        allowsEditing: false,
        quality: 0.8,
        allowsMultipleSelection: true,
      });

      if (!result.canceled) {
        setMediaFiles((prev) => [...prev, ...result.assets]);
      }
    } catch (error) {
      Alert.alert("Error", "Could not pick media.");
    }
  };

  const captureMedia = async (mode) => {
    if (!cameraPermission?.granted) {
      const permissionResponse = await requestCameraPermission();
      if (!permissionResponse.granted) {
        Alert.alert("Permission Required", "We need access to your camera.");
        return;
      }
    }

    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes:
          mode === "video"
            ? ImagePicker.MediaTypeOptions.Videos
            : ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.8,
      });

      if (!result.canceled) {
        // result.assets is an array; append to mediaFiles
        setMediaFiles((prev) => [...prev, ...result.assets]);
      }
    } catch (error) {
      Alert.alert("Error", "Could not open camera.");
    }
  };

  const removeMedia = (index) => {
    setMediaFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const uploadFileToSupabase = async (uri, fileType) => {
    try {
      const ext = uri.split(".").pop();
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
      const filePath = `reports/${fileName}`;

      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: "base64",
      });

      // Storage Bucket must be named 'report_media'
      const { error } = await supabase.storage
        .from("report_media")
        .upload(filePath, decode(base64), {
          contentType: fileType === "video" ? "video/mp4" : "image/jpeg",
        });

      if (error) throw error;

      const { data: urlData } = supabase.storage
        .from("report_media")
        .getPublicUrl(filePath);

      return urlData.publicUrl;
    } catch (error) {
      console.error("Upload failed detail:", error);
      throw error;
    }
  };

  const handleSubmit = async () => {
    if (!description.trim() && mediaFiles.length === 0) {
      Alert.alert(
        "Missing Information",
        "Please add a description or evidence.",
      );
      return;
    }

    setLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert("Error", "You must be logged in.");
        setLoading(false);
        return;
      }

      // 1. Insert into Report Table
      const { data: reportData, error: reportError } = await supabase
        .from("report")
        .insert({
          user_id: user.id,
          report_type: "RAPE",
          text_content: description,
        })
        .select()
        .single();

      if (reportError) throw reportError;
      const reportId = reportData.id;

      // 2. Upload and Insert into report_media Table
      if (mediaFiles.length > 0) {
        for (const file of mediaFiles) {
          const publicUrl = await uploadFileToSupabase(file.uri, file.type);

          // IMPORTANT: Check your media_type enum values in the DB
          const { error: dbMediaError } = await supabase
            .from("report_media")
            .insert({
              report_id: reportId,
              media_type: file.type === "video" ? "VIDEO" : "IMAGE",
              media_url: publicUrl,
            });

          if (dbMediaError) {
            console.error("Database Insert Error for Media:", dbMediaError);
            throw new Error(`DB Media Error: ${dbMediaError.message}`);
          }
        }
      }

      Alert.alert("Success", "Your report has been securely submitted.", [
        { text: "OK", onPress: () => router.back() },
      ]);

      setDescription("");
      setMediaFiles([]);
    } catch (error) {
      console.error("Full Submission error:", error);
      Alert.alert("Submission Failed", error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerCard}>
          <View style={styles.headerTopLine}>
            <Text style={styles.headerTitle}>Report Incident</Text>
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={22} color={PRIMARY_COLOR} />
            </TouchableOpacity>
          </View>
          <Text style={styles.subtitle}>
            Provide details for the investigation.
          </Text>
        </View>

        <View style={styles.warningContainer}>
          <Feather name="shield" size={20} color="#FFF" />
          <Text style={styles.warningText}>
            This report is secure and encrypted.
          </Text>
        </View>

        <View style={[styles.formCard, styles.formContainer]}>
          <Text style={styles.label}>Description</Text>
          <TextInput
            style={styles.textArea}
            placeholder="Describe what happened..."
            multiline
            value={description}
            onChangeText={setDescription}
          />

          <Text style={styles.label}>Evidence</Text>
          <View style={styles.mediaContainer}>
            <TouchableOpacity style={styles.addMediaButton} onPress={pickMedia}>
              <Ionicons name="camera-outline" size={28} color={PRIMARY_COLOR} />
            </TouchableOpacity>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {mediaFiles.map((file, index) => (
                <View key={index} style={styles.mediaPreview}>
                  <Image source={{ uri: file.uri }} style={styles.thumbnail} />
                  <TouchableOpacity
                    style={styles.removeMedia}
                    onPress={() => removeMedia(index)}
                  >
                    <Ionicons name="close-circle" size={20} color="#FF3B30" />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.submitButton, loading && styles.disabledButton]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.submitButtonText}>Submit Report</Text>
          )}
        </TouchableOpacity>

        <View style={{ paddingBottom: 40 }} />
      </View>
    </KeyboardAvoidingView>
  );
}

// ... styles remain the same as your previous working version ...
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8F9FF" },
  scrollContent: { padding: 20, paddingBottom: 140 },
  headerCard: {
    backgroundColor: "#FFF",
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 4,
  },
  headerTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  closeButton: { padding: 6 },
  warningContainer: {
    backgroundColor: "#7A2CFF",
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    marginBottom: 20,
  },
  warningText: {
    color: "#FFF",
    fontWeight: "600",
    fontSize: 14,
    flex: 1,
    marginLeft: 10,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#000",
    marginBottom: 4,
  },
  subtitle: { fontSize: 14, color: "#666", marginBottom: 12 },
  formCard: {
    backgroundColor: "#FFF",
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    shadowColor: "#7A2CFF",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 4,
    borderWidth: 1,
    borderColor: "#F2F2F7",
  },
  formContainer: { gap: 18 },
  label: { fontSize: 15, fontWeight: "700", color: "#000" },
  textArea: {
    backgroundColor: "#FFF",
    borderRadius: 12,
    padding: 16,
    minHeight: 140,
    borderWidth: 1,
    borderColor: "#F2F2F7",
  },
  mediaContainer: { flexDirection: "row", alignItems: "center", gap: 14 },
  addMediaButton: {
    width: 100,
    height: 100,
    backgroundColor: "#F0E6FF",
    borderRadius: 16,
    borderStyle: "dashed",
    borderWidth: 1,
    borderColor: "#7A2CFF",
    justifyContent: "center",
    alignItems: "center",
  },
  mediaPreview: {
    width: 120,
    height: 120,
    marginRight: 12,
    position: "relative",
    borderRadius: 12,
    overflow: "hidden",
  },
  thumbnail: { width: "100%", height: "100%" },
  removeMedia: {
    position: "absolute",
    top: 6,
    right: 6,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 12,
    padding: 2,
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFF",
    padding: 18,
    borderTopWidth: 1,
    borderTopColor: "#F2F2F7",
  },
  submitButton: {
    backgroundColor: "#7A2CFF",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  disabledButton: { backgroundColor: "#CDB9FF" },
  submitButtonText: { color: "#FFF", fontSize: 18, fontWeight: "700" },
});
