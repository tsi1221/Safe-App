import { Feather, Ionicons } from "@expo/vector-icons";
import { ResizeMode, Video } from "expo-av";
import * as FileSystem from "expo-file-system";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Easing,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../supa/supabase-client";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const PRIMARY_COLOR = "#7A2CFF";
const PRIMARY_LIGHT = "#9A5CFF";
const PRIMARY_DARK = "#5A00CC";

export default function ViewIncidentsScreen() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalMedia, setModalMedia] = useState(null);
  const [expandedReports, setExpandedReports] = useState({});
  const [viewAllModalVisible, setViewAllModalVisible] = useState(false);
  const [selectedReportMedia, setSelectedReportMedia] = useState([]);
  const [downloading, setDownloading] = useState(false);

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const modalScale = useRef(new Animated.Value(0.8)).current;
  const modalOpacity = useRef(new Animated.Value(0)).current;
  const viewAllModalScale = useRef(new Animated.Value(0.8)).current;
  const viewAllModalOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fetchReports();

    // Entry animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const toggleReportExpansion = (reportId) => {
    setExpandedReports((prev) => ({
      ...prev,
      [reportId]: !prev[reportId],
    }));
  };

  const openMediaModal = (media) => {
    setModalMedia(media);
    setModalVisible(true);
    // Animate modal in
    Animated.parallel([
      Animated.timing(modalScale, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.back(1.2)),
        useNativeDriver: true,
      }),
      Animated.timing(modalOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeMediaModal = () => {
    // Animate modal out
    Animated.parallel([
      Animated.timing(modalScale, {
        toValue: 0.8,
        duration: 250,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(modalOpacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setModalVisible(false);
      setModalMedia(null);
    });
  };

  const openViewAllModal = (mediaArray) => {
    setSelectedReportMedia(mediaArray);
    setViewAllModalVisible(true);
    // Animate modal in
    Animated.parallel([
      Animated.timing(viewAllModalScale, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.back(1.2)),
        useNativeDriver: true,
      }),
      Animated.timing(viewAllModalOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeViewAllModal = () => {
    // Animate modal out
    Animated.parallel([
      Animated.timing(viewAllModalScale, {
        toValue: 0.8,
        duration: 250,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(viewAllModalOpacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setViewAllModalVisible(false);
      setSelectedReportMedia([]);
    });
  };

  const fetchReports = useCallback(async () => {
    try {
      setLoading(true);
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) {
        setReports([]);
        return;
      }

      const { data, error } = await supabase
        .from("report")
        .select(
          `
          id,
          created_at,
          report_type,
          text_content,
          status,
          report_media (
            id,
            media_type,
            media_url
          )
        `,
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setReports(data || []);
    } catch (error) {
      console.error("Error fetching reports:", error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchReports();
  }, [fetchReports]);

  const getReportIcon = (type) => {
    switch (type?.toLowerCase()) {
      case "emergency":
        return { icon: "alert-circle", color: "#FF3B30" };
      case "safety":
        return { icon: "shield", color: "#34C759" };
      case "maintenance":
        return { icon: "tool", color: "#FF9500" };
      case "environment":
        return { icon: "leaf", color: "#32D74B" };
      default:
        return { icon: "flag", color: PRIMARY_COLOR };
    }
  };

  const formatTimeAgo = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);

    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const downloadMedia = async (media) => {
    try {
      setDownloading(true);

      // Extract file extension from URL
      const url = media.media_url;
      const fileExtension = url.split(".").pop().split("?")[0];
      const fileName = `incident_evidence_${Date.now()}.${fileExtension}`;

      // Define download path
      const downloadPath = `${FileSystem.documentDirectory}${fileName}`;

      // Download file
      const downloadResult = await FileSystem.downloadAsync(url, downloadPath);

      if (downloadResult.status === 200) {
        Alert.alert("Download Complete", `File saved to: ${downloadPath}`, [
          { text: "OK" },
        ]);
      } else {
        throw new Error("Download failed");
      }
    } catch (error) {
      console.error("Download error:", error);
      Alert.alert(
        "Download Failed",
        "Unable to download the file. Please try again.",
        [{ text: "OK" }],
      );
    } finally {
      setDownloading(false);
    }
  };

  const renderMedia = (media, index, totalCount, showCountBadge = true) => {
    const mediaStyle = [
      styles.mediaItem,
      index === 0 && styles.firstMediaItem,
      index > 0 && styles.additionalMediaItem,
    ];

    if (media.media_type === "VIDEO") {
      return (
        <TouchableOpacity
          key={media.id}
          style={mediaStyle}
          activeOpacity={0.9}
          onPress={() => openMediaModal(media)}
        >
          <Video
            style={styles.videoPlayer}
            source={{ uri: media.media_url }}
            useNativeControls
            resizeMode={ResizeMode.COVER}
            isLooping={false}
          />
          <View style={styles.videoOverlay}>
            <Ionicons name="play-circle" size={30} color="#FFF" />
          </View>
        </TouchableOpacity>
      );
    }
    return (
      <TouchableOpacity
        key={media.id}
        style={mediaStyle}
        activeOpacity={0.9}
        onPress={() => openMediaModal(media)}
      >
        <Image source={{ uri: media.media_url }} style={styles.imageMedia} />
        {showCountBadge && index === 0 && totalCount > 1 && (
          <View style={styles.mediaCountBadge}>
            <Text style={styles.mediaCountText}>+{totalCount - 1}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderReportItem = ({ item, index }) => {
    const { icon, color: iconColor } = getReportIcon(item.report_type);
    const mediaCount = item.report_media?.length || 0;
    const isExpanded = expandedReports[item.id] || false;

    return (
      <Animated.View
        style={[
          styles.card,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        {/* Card Header */}
        <View style={styles.cardHeader}>
          <View style={styles.typeContainer}>
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: `${iconColor}15` },
              ]}
            >
              <Feather name={icon} size={20} color={iconColor} />
            </View>
            <View style={styles.typeInfo}>
              <Text style={styles.typeLabel}>
                {item.report_type || "Incident"}
              </Text>
              <Text style={styles.timestamp}>
                {formatTimeAgo(item.created_at)}
              </Text>
            </View>
          </View>
        </View>

        {/* Report Content with Read More */}
        <View style={styles.contentContainer}>
          <Text
            style={styles.reportText}
            numberOfLines={isExpanded ? undefined : 4}
          >
            {item.text_content}
          </Text>
          {item.text_content.length > 150 && (
            <TouchableOpacity onPress={() => toggleReportExpansion(item.id)}>
              <Text style={styles.readMore}>
                {isExpanded ? "Read less" : "Read more"}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Media Gallery */}
        {mediaCount > 0 && (
          <View style={styles.mediaSection}>
            <View style={styles.mediaHeader}>
              <Feather name="camera" size={16} color={PRIMARY_COLOR} />
              <Text style={styles.mediaLabel}>
                Evidence ({mediaCount} {mediaCount === 1 ? "file" : "files"})
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.mediaScrollContent}
            >
              {item.report_media
                .slice(0, 3)
                .map((media, index) =>
                  renderMedia(media, index, item.report_media.length),
                )}

              {mediaCount > 3 && (
                <TouchableOpacity
                  style={styles.viewAllMedia}
                  onPress={() => openViewAllModal(item.report_media)}
                >
                  <View style={styles.viewAllOverlay}>
                    <Text style={styles.viewAllText}>+{mediaCount - 3}</Text>
                    <Text style={styles.viewAllSubtext}>View All</Text>
                  </View>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        )}
      </Animated.View>
    );
  };

  const renderViewAllMediaItem = ({ item, index }) => {
    return renderMedia(item, index, selectedReportMedia.length, false);
  };

  if (loading && !refreshing) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.loadingCard}>
          <ActivityIndicator size="large" color={PRIMARY_COLOR} />
          <Text style={styles.loadingText}>Loading Reports...</Text>
          <Text style={styles.loadingSubtext}>
            Fetching your incident history
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>Your Reports</Text>
            <Text style={styles.subtitle}>
              {reports.length} {reports.length === 1 ? "Incident" : "Incidents"}{" "}
              Recorded
            </Text>
          </View>
          <TouchableOpacity style={styles.refreshButton} onPress={fetchReports}>
            <Ionicons name="refresh" size={24} color={PRIMARY_COLOR} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Reports List */}
      <FlatList
        data={reports}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderReportItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[PRIMARY_COLOR]}
            tintColor={PRIMARY_COLOR}
            progressViewOffset={100}
          />
        }
        ListEmptyComponent={
          <Animated.View style={[styles.emptyContainer, { opacity: fadeAnim }]}>
            <View style={styles.emptyIllustration}>
              <View style={styles.emptyCircle}>
                <Feather name="folder" size={60} color={PRIMARY_LIGHT} />
              </View>
              <Text style={styles.emptyTitle}>No Reports Found</Text>
              <Text style={styles.emptySubtitle}>
                You haven't submitted any incident reports yet
              </Text>
            </View>
          </Animated.View>
        }
      />

      {/* Media Preview Modal */}
      <Modal
        visible={modalVisible}
        transparent={true}
        animationType="none"
        onRequestClose={closeMediaModal}
      >
        <Animated.View
          style={[
            styles.modalOverlay,
            {
              opacity: modalOpacity,
            },
          ]}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={closeMediaModal}
          >
            <Animated.View
              style={[
                styles.modalContainer,
                {
                  transform: [{ scale: modalScale }],
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <TouchableOpacity
                  style={styles.modalCloseButton}
                  onPress={closeMediaModal}
                >
                  <Ionicons name="close" size={28} color="#FFF" />
                </TouchableOpacity>
              </View>

              {modalMedia?.media_type === "VIDEO" ? (
                <Video
                  style={styles.modalVideo}
                  source={{ uri: modalMedia.media_url }}
                  useNativeControls
                  resizeMode={ResizeMode.CONTAIN}
                  isLooping={false}
                  shouldPlay={true}
                  videoStyle={styles.videoPlayer}
                />
              ) : (
                <Image
                  source={{ uri: modalMedia?.media_url }}
                  style={styles.modalImage}
                  resizeMode="contain"
                />
              )}

              <View style={styles.modalFooter}>
                <Text style={styles.modalTypeText}>
                  {modalMedia?.media_type === "VIDEO" ? "Video" : "Photo"}
                </Text>
                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.modalActionButton}
                    onPress={() => downloadMedia(modalMedia)}
                    disabled={downloading}
                  >
                    {downloading ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Feather name="download" size={20} color="#FFF" />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </Animated.View>
          </TouchableOpacity>
        </Animated.View>
      </Modal>

      {/* View All Evidence Modal */}
      <Modal
        visible={viewAllModalVisible}
        transparent={true}
        animationType="none"
        onRequestClose={closeViewAllModal}
      >
        <Animated.View
          style={[
            styles.modalOverlay,
            {
              opacity: viewAllModalOpacity,
            },
          ]}
        >
          <View style={styles.modalBackdrop}>
            <Animated.View
              style={[
                styles.viewAllModalContainer,
                {
                  transform: [{ scale: viewAllModalScale }],
                },
              ]}
            >
              <View style={styles.viewAllModalHeader}>
                <Text style={styles.viewAllModalTitle}>
                  All Evidence ({selectedReportMedia.length} files)
                </Text>
                <TouchableOpacity
                  style={styles.modalCloseButton}
                  onPress={closeViewAllModal}
                >
                  <Ionicons name="close" size={28} color="#FFF" />
                </TouchableOpacity>
              </View>

              <FlatList
                data={selectedReportMedia}
                keyExtractor={(item) => item.id.toString()}
                renderItem={renderViewAllMediaItem}
                numColumns={2}
                contentContainerStyle={styles.viewAllGrid}
                showsVerticalScrollIndicator={false}
                columnWrapperStyle={styles.viewAllColumnWrapper}
              />

              <View style={styles.viewAllModalFooter}>
                <Text style={styles.viewAllModalSubtitle}>
                  Tap on any file to preview
                </Text>
              </View>
            </Animated.View>
          </View>
        </Animated.View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8F9FF",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8F9FF",
  },
  loadingCard: {
    backgroundColor: "#FFF",
    padding: 40,
    borderRadius: 20,
    alignItems: "center",
    shadowColor: PRIMARY_COLOR,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  loadingText: {
    marginTop: 20,
    fontSize: 18,
    fontWeight: "700",
    color: "#000",
  },
  loadingSubtext: {
    marginTop: 8,
    fontSize: 14,
    color: "#8E8E93",
  },
  header: {
    backgroundColor: "#FFF",
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  greeting: {
    fontSize: 32,
    fontWeight: "800",
    color: "#000",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    color: PRIMARY_COLOR,
    fontWeight: "600",
    marginTop: 4,
  },
  refreshButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#F0E6FF",
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 100,
  },
  card: {
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
    shadowColor: PRIMARY_COLOR,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 6,
    borderWidth: 1,
    borderColor: "#F2F2F7",
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  typeContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  typeInfo: {
    flex: 1,
  },
  typeLabel: {
    fontSize: 16,
    fontWeight: "700",
    color: "#000",
    marginBottom: 4,
  },
  timestamp: {
    fontSize: 13,
    color: "#8E8E93",
    fontWeight: "500",
  },
  contentContainer: {
    marginBottom: 20,
  },
  reportText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#333",
  },
  readMore: {
    fontSize: 14,
    color: PRIMARY_COLOR,
    fontWeight: "600",
    marginTop: 8,
  },
  mediaSection: {
    marginBottom: 20,
  },
  mediaHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  mediaLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#000",
    marginLeft: 8,
  },
  mediaScrollContent: {
    paddingRight: 20,
  },
  mediaItem: {
    width: 120,
    height: 120,
    borderRadius: 16,
    overflow: "hidden",
    position: "relative",
  },
  firstMediaItem: {
    marginRight: 12,
  },
  additionalMediaItem: {
    marginRight: 12,
    opacity: 0.9,
  },
  videoPlayer: {
    width: "100%",
    height: "100%",
  },
  videoOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  imageMedia: {
    width: "100%",
    height: "100%",
  },
  mediaCountBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  mediaCountText: {
    color: "#FFF",
    fontSize: 12,
    fontWeight: "700",
  },
  viewAllMedia: {
    width: 120,
    height: 120,
    borderRadius: 16,
    backgroundColor: PRIMARY_COLOR,
    justifyContent: "center",
    alignItems: "center",
  },
  viewAllOverlay: {
    alignItems: "center",
  },
  viewAllText: {
    fontSize: 24,
    fontWeight: "800",
    color: "#FFF",
  },
  viewAllSubtext: {
    fontSize: 12,
    color: "#FFF",
    fontWeight: "600",
    marginTop: 4,
  },
  emptyContainer: {
    marginTop: 60,
    alignItems: "center",
  },
  emptyIllustration: {
    alignItems: "center",
    padding: 40,
  },
  emptyCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#F0E6FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#000",
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 16,
    color: "#8E8E93",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 24,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  modalContainer: {
    width: SCREEN_WIDTH * 0.95,
    height: SCREEN_HEIGHT * 0.85,
    backgroundColor: "#000",
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    shadowColor: PRIMARY_COLOR,
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.5,
    shadowRadius: 30,
    elevation: 20,
  },
  modalHeader: {
    padding: 20,
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  modalCloseButton: {
    alignSelf: "flex-end",
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalImage: {
    width: "100%",
    height: "100%",
  },
  modalVideo: {
    width: "100%",
    height: "100%",
  },
  modalFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.7)",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalTypeText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 1,
  },
  modalActions: {
    flexDirection: "row",
    gap: 12,
  },
  modalActionButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PRIMARY_COLOR,
    justifyContent: "center",
    alignItems: "center",
  },
  // View All Modal Styles
  viewAllModalContainer: {
    width: SCREEN_WIDTH * 0.95,
    height: SCREEN_HEIGHT * 0.85,
    backgroundColor: "#000",
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    shadowColor: PRIMARY_COLOR,
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.5,
    shadowRadius: 30,
    elevation: 20,
  },
  viewAllModalHeader: {
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.3)",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  viewAllModalTitle: {
    color: "#FFF",
    fontSize: 18,
    fontWeight: "700",
    flex: 1,
    marginRight: 20,
  },
  viewAllGrid: {
    padding: 20,
    paddingBottom: 80,
  },
  viewAllColumnWrapper: {
    justifyContent: "space-between",
    marginBottom: 12,
  },
  viewAllModalFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
  },
  viewAllModalSubtitle: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "500",
    opacity: 0.8,
  },
});
