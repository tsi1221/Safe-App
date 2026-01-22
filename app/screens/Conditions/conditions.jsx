import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  Easing,
  FlatList,
  Modal,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../supa/supabase-client";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const categories = [
  { id: "all", label: "All", icon: "grid" },
  { id: "First Aid", label: "First Aid", icon: "medkit" },
  { id: "Natural Disasters", label: "Disasters", icon: "warning" },
  { id: "Medical Emergency", label: "Medical", icon: "medkit-outline" },
  { id: "Fire Safety", label: "Fire Safety", icon: "flame" },
  { id: "Personal Safety", label: "Personal Safety", icon: "shield" },
  { id: "Emergency Prep", label: "Preparation", icon: "checkbox" },
];

export default function KnowledgeBaseScreen() {
  const router = useRouter();
  const [articles, setArticles] = useState([]);
  const [filteredArticles, setFilteredArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [bookmarks, setBookmarks] = useState(new Set());

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  const modalAnim = useRef(new Animated.Value(0)).current;
  const skeletonAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadArticles();

    // Start animations
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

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
  }, []);

  useEffect(() => {
    filterArticles();
  }, [articles, selectedCategory, searchQuery]);

  const loadArticles = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) {
        router.replace("/screens/Login/Login");
        return;
      }

      const { data, error } = await supabase
        .from("knowledge_base")
        .select(
          `
          id,
          title,
          content,
          category,
          tags,
          difficulty_level,
          estimated_read_time,
          featured,
          created_at,
          view_count,
          profiles(full_name, avatar_url)
        `,
        )
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Increment view count for featured articles
      const updatedArticles = (data || []).map((article) => ({
        ...article,
        author: article.profiles || {},
      }));

      setArticles(updatedArticles);
    } catch (error) {
      console.error("Failed loading articles:", error);
      Alert.alert("Error", "Failed to load knowledge base articles");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadArticles();
  }, [loadArticles]);

  const filterArticles = () => {
    let filtered = [...articles];

    // Filter by category
    if (selectedCategory !== "all") {
      filtered = filtered.filter(
        (article) => article.category === selectedCategory,
      );
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (article) =>
          article.title.toLowerCase().includes(query) ||
          article.content.toLowerCase().includes(query) ||
          article.tags?.some((tag) => tag.toLowerCase().includes(query)),
      );
    }

    setFilteredArticles(filtered);
  };

  const openArticle = (article) => {
    setSelectedArticle(article);
    Animated.spring(modalAnim, {
      toValue: 1,
      tension: 50,
      friction: 7,
      useNativeDriver: true,
    }).start(() => {
      setModalVisible(true);
    });

    // Increment view count
    incrementViewCount(article.id);
  };

  const closeModal = () => {
    Animated.timing(modalAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      setModalVisible(false);
      setSelectedArticle(null);
    });
  };

  const incrementViewCount = async (articleId) => {
    try {
      await supabase.rpc("increment_view_count", { article_id: articleId });
    } catch (error) {
      console.error("Error incrementing view count:", error);
    }
  };

  const toggleBookmark = (articleId) => {
    setBookmarks((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(articleId)) {
        newSet.delete(articleId);
      } else {
        newSet.add(articleId);
      }
      return newSet;
    });
  };

  const shareArticle = async (article) => {
    try {
      await Share.share({
        title: article.title,
        message: `${article.title}\n\n${article.content.substring(0, 200)}...\n\nLearn more in Safety First App!`,
        url: "https://safetyfirst.app",
      });
    } catch (error) {
      console.error("Error sharing:", error);
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const renderCategoryButton = ({ item }) => {
    const isSelected = selectedCategory === item.id;

    return (
      <TouchableOpacity
        style={[
          styles.categoryButton,
          isSelected && styles.categoryButtonSelected,
        ]}
        onPress={() => setSelectedCategory(item.id)}
      >
        <Ionicons
          name={item.icon}
          size={20}
          color={isSelected ? "#FFF" : "#7A2CFF"}
        />
        <Text
          style={[
            styles.categoryText,
            isSelected && styles.categoryTextSelected,
          ]}
        >
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderArticle = ({ item, index }) => {
    const isBookmarked = bookmarks.has(item.id);
    const opacity = fadeAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.5, 1],
    });

    const translateY = slideAnim.interpolate({
      inputRange: [0, 30],
      outputRange: [0, 30 * (index + 1)],
    });

    return (
      <Animated.View
        style={[
          styles.articleCard,
          {
            opacity,
            transform: [{ translateY }, { scale: scaleAnim }],
          },
        ]}
      >
        <TouchableOpacity
          style={styles.articleContent}
          onPress={() => openArticle(item)}
          activeOpacity={0.9}
        >
          {/* Article Title */}
          <Text style={styles.articleTitle} numberOfLines={2}>
            {item.title}
          </Text>

          {/* Article Info */}
          <View style={styles.articleMeta}>
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={14} color="#8E8E93" />
              <Text style={styles.metaText}>
                {item.estimated_read_time || 5} min read
              </Text>
            </View>

            <View style={styles.metaItem}>
              <Ionicons name="school-outline" size={14} color="#8E8E93" />
              <Text style={styles.metaText}>
                {item.difficulty_level || "Beginner"}
              </Text>
            </View>
          </View>

          {/* Tags */}
          {item.tags && item.tags.length > 0 && (
            <View style={styles.tagsContainer}>
              {item.tags.slice(0, 3).map((tag, tagIndex) => (
                <View key={tagIndex} style={styles.tag}>
                  <Text style={styles.tagText}>#{tag}</Text>
                </View>
              ))}
              {item.tags.length > 3 && (
                <View style={styles.moreTags}>
                  <Text style={styles.moreTagsText}>
                    +{item.tags.length - 3}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Card Footer */}
          <View style={styles.cardFooter}>
            <View style={styles.authorInfo}>
              <Text style={styles.authorText}>
                {item.author?.full_name
                  ? `By ${item.author.full_name}`
                  : "Safety First"}
              </Text>
              <Text style={styles.dateText}>{formatDate(item.created_at)}</Text>
            </View>

            <View style={styles.actionButtons}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => shareArticle(item)}
              >
                <Ionicons name="share-outline" size={20} color="#8E8E93" />
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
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
        <View style={styles.skeletonSearch} />

        <View style={styles.skeletonCategories}>
          {[1, 2, 3, 4, 5].map((_, index) => (
            <Animated.View
              key={index}
              style={[styles.skeletonCategory, { opacity }]}
            />
          ))}
        </View>

        <View style={styles.skeletonArticles}>
          {[1, 2, 3].map((_, index) => (
            <Animated.View
              key={index}
              style={[styles.skeletonArticle, { opacity }]}
            >
              <View style={styles.skeletonArticleHeader}>
                <View style={styles.skeletonBadge} />
                <View style={styles.skeletonBadgeSmall} />
              </View>
              <View style={styles.skeletonTitle} />
              <View style={styles.skeletonMeta}>
                <View style={styles.skeletonMetaItem} />
                <View style={styles.skeletonMetaItem} />
              </View>
              <View style={styles.skeletonTags}>
                <View style={styles.skeletonTag} />
                <View style={styles.skeletonTag} />
              </View>
              <View style={styles.skeletonFooter} />
            </Animated.View>
          ))}
        </View>
      </View>
    );
  };

  const ArticleModal = () => (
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
                    outputRange: [Dimensions.get("window").height, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {selectedArticle && (
            <>
              <View style={styles.modalHeader}>
                <View style={styles.modalCategoryBadge}>
                  <Text style={styles.modalCategoryText}>
                    {selectedArticle.category}
                  </Text>
                </View>

                <View style={styles.modalHeaderActions}>
                  <TouchableOpacity
                    style={styles.modalActionButton}
                    onPress={() => shareArticle(selectedArticle)}
                  >
                    <Ionicons name="share-outline" size={24} color="#7A2CFF" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.modalActionButton}
                    onPress={closeModal}
                  >
                    <Ionicons name="close" size={24} color="#8E8E93" />
                  </TouchableOpacity>
                </View>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalBody}
              >
                <Text style={styles.modalTitle}>{selectedArticle.title}</Text>

                <View style={styles.modalMeta}>
                  <View style={styles.modalMetaItem}>
                    <Ionicons name="time-outline" size={16} color="#8E8E93" />
                    <Text style={styles.modalMetaText}>
                      {selectedArticle.estimated_read_time || 5} min read
                    </Text>
                  </View>

                  <View style={styles.modalMetaItem}>
                    <Ionicons
                      name="calendar-outline"
                      size={16}
                      color="#8E8E93"
                    />
                    <Text style={styles.modalMetaText}>
                      {formatDate(selectedArticle.created_at)}
                    </Text>
                  </View>
                </View>

                {selectedArticle.tags && selectedArticle.tags.length > 0 && (
                  <View style={styles.modalTags}>
                    {selectedArticle.tags.map((tag, index) => (
                      <View key={index} style={styles.modalTag}>
                        <Text style={styles.modalTagText}>#{tag}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={styles.contentContainer}>
                  <Text style={styles.contentText}>
                    {selectedArticle.content}
                  </Text>
                </View>

                <View style={styles.keyTakeaways}>
                  <View style={styles.takeawaysHeader}>
                    <Ionicons name="bulb-outline" size={24} color="#7A2CFF" />
                    <Text style={styles.takeawaysTitle}>Key Takeaways</Text>
                  </View>

                  <View style={styles.takeawaysList}>
                    {/* Extract first 3-5 bullet points from content */}
                    {selectedArticle.content
                      .split("\n")
                      .filter(
                        (line) =>
                          line.trim().startsWith("- ") ||
                          line.trim().startsWith("* "),
                      )
                      .slice(0, 5)
                      .map((point, index) => (
                        <View key={index} style={styles.takeawayItem}>
                          <Ionicons
                            name="checkmark-circle"
                            size={16}
                            color="#7A2CFF"
                          />
                          <Text style={styles.takeawayText}>
                            {point.replace(/^[-\*]\s*/, "")}
                          </Text>
                        </View>
                      ))}
                  </View>
                </View>
              </ScrollView>

              <View style={styles.modalFooter}>
                <TouchableOpacity
                  style={styles.shareButton}
                  onPress={() => shareArticle(selectedArticle)}
                >
                  <Ionicons name="share-outline" size={20} color="#FFF" />
                  <Text style={styles.shareButtonText}>Share</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  );

  const SearchModal = () => (
    <Modal
      animationType="slide"
      transparent={true}
      visible={searching}
      onRequestClose={() => setSearching(false)}
    >
      <SafeAreaView style={styles.searchOverlay}>
        <View style={styles.searchHeader}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search safety topics..."
            placeholderTextColor="#999"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          <TouchableOpacity
            style={styles.closeSearchButton}
            onPress={() => {
              setSearchQuery("");
              setSearching(false);
            }}
          >
            <Ionicons name="close" size={24} color="#8E8E93" />
          </TouchableOpacity>
        </View>

        {searchQuery.trim() && (
          <View style={styles.searchResults}>
            <Text style={styles.searchResultsTitle}>
              {filteredArticles.length} results for "{searchQuery}"
            </Text>

            <FlatList
              data={filteredArticles}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.searchResultItem}
                  onPress={() => {
                    setSearching(false);
                    setTimeout(() => openArticle(item), 100);
                  }}
                >
                  <Text style={styles.searchResultTitle}>{item.title}</Text>
                  <Text style={styles.searchResultCategory}>
                    {item.category}
                  </Text>
                  <Text style={styles.searchResultSnippet} numberOfLines={2}>
                    {item.content.substring(0, 100)}...
                  </Text>
                </TouchableOpacity>
              )}
              showsVerticalScrollIndicator={false}
            />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );

  if (loading) {
    return <View style={styles.container}>{renderSkeleton()}</View>;
  }

  return (
    <View style={styles.container}>
      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <TouchableOpacity
          style={styles.searchBar}
          onPress={() => setSearching(true)}
        >
          <Ionicons name="search" size={20} color="#8E8E93" />
          <Text style={styles.searchPlaceholder}>Search safety topics...</Text>
        </TouchableOpacity>
      </View>

      {/* Categories */}
      <View style={styles.categoriesContainer}>
        <FlatList
          data={categories}
          keyExtractor={(item) => item.id}
          renderItem={renderCategoryButton}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesList}
        />
      </View>

      {/* Featured Banner */}
      {articles.some((article) => article.featured) && (
        <View style={styles.featuredBanner}>
          <Ionicons name="star" size={24} color="#7A2CFF" />
          <View style={styles.featuredBannerContent}>
            <Text style={styles.featuredBannerTitle}>Featured Guide</Text>
            <Text style={styles.featuredBannerText}>
              Check out our most important safety articles
            </Text>
          </View>
        </View>
      )}

      {/* Articles List */}
      <FlatList
        data={filteredArticles}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderArticle}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#7A2CFF"]}
            tintColor="#7A2CFF"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="book-outline" size={80} color="#E5E5EA" />
            <Text style={styles.emptyStateTitle}>
              {searchQuery ? "No results found" : "No articles yet"}
            </Text>
            <Text style={styles.emptyStateSubtitle}>
              {searchQuery
                ? "Try a different search term"
                : "Check back soon for safety knowledge articles"}
            </Text>
          </View>
        }
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text style={styles.sectionTitle}>
              {selectedCategory === "all"
                ? "All Safety Guides"
                : `${selectedCategory} Guides`}
              <Text style={styles.sectionCount}>
                {" "}
                ({filteredArticles.length})
              </Text>
            </Text>
          </View>
        }
      />

      <ArticleModal />
      <SearchModal />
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
  headerTitleContainer: {
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#000",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8E8E93",
    marginTop: 2,
  },
  statsButton: {
    padding: 4,
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  searchPlaceholder: {
    fontSize: 16,
    color: "#8E8E93",
    flex: 1,
  },
  categoriesContainer: {
    paddingBottom: 12,
  },
  categoriesList: {
    paddingHorizontal: 16,
    gap: 8,
  },
  categoryButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F2F2F7",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 6,
  },
  categoryButtonSelected: {
    backgroundColor: "#7A2CFF",
  },
  categoryText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#7A2CFF",
  },
  categoryTextSelected: {
    color: "#FFFFFF",
  },
  featuredBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF8E1",
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: "#FFEAA7",
  },
  featuredBannerContent: {
    flex: 1,
  },
  featuredBannerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#000",
    marginBottom: 2,
  },
  featuredBannerText: {
    fontSize: 14,
    color: "#7A2CFF",
    opacity: 0.8,
  },
  listContent: {
    paddingBottom: 100,
  },
  listHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#000",
  },
  sectionCount: {
    color: "#8E8E93",
    fontWeight: "400",
  },
  articleCard: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#F2F2F7",
  },
  articleContent: {
    padding: 20,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  categoryBadge: {
    backgroundColor: "#007AFF20",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  categoryBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#007AFF",
  },
  featuredBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#7A2CFF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  featuredText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#000",
  },
  articleTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#000",
    marginBottom: 12,
    lineHeight: 24,
  },
  articleMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginBottom: 12,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: "#8E8E93",
  },
  tagsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
  },
  tag: {
    backgroundColor: "#F2F2F7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  tagText: {
    fontSize: 11,
    color: "#8E8E93",
    fontWeight: "500",
  },
  moreTags: {
    backgroundColor: "#F2F2F7",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  moreTagsText: {
    fontSize: 11,
    color: "#8E8E93",
    fontWeight: "500",
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#F2F2F7",
  },
  authorInfo: {
    flex: 1,
  },
  authorText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#000",
    marginBottom: 2,
  },
  dateText: {
    fontSize: 12,
    color: "#8E8E93",
  },
  actionButtons: {
    flexDirection: "row",
    gap: 12,
  },
  actionButton: {
    padding: 4,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#000",
    marginTop: 24,
    marginBottom: 8,
  },
  emptyStateSubtitle: {
    fontSize: 14,
    color: "#8E8E93",
    textAlign: "center",
    lineHeight: 20,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  modalContent: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: 50,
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
  modalCategoryBadge: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
  modalCategoryText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  modalHeaderActions: {
    flexDirection: "row",
    gap: 12,
  },
  modalActionButton: {
    padding: 4,
  },
  modalBody: {
    padding: 20,
    paddingBottom: 100,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#000",
    marginBottom: 16,
    lineHeight: 32,
  },
  modalMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginBottom: 16,
  },
  modalMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  modalMetaText: {
    fontSize: 14,
    color: "#8E8E93",
  },
  modalTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 24,
  },
  modalTag: {
    backgroundColor: "#F2F2F7",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  modalTagText: {
    fontSize: 12,
    color: "#8E8E93",
    fontWeight: "500",
  },
  contentContainer: {
    marginBottom: 32,
  },
  contentText: {
    fontSize: 16,
    lineHeight: 24,
    color: "#333",
  },
  keyTakeaways: {
    backgroundColor: "#F8F9FA",
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#E9ECEF",
  },
  takeawaysHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  takeawaysTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#000",
  },
  takeawaysList: {
    gap: 12,
  },
  takeawayItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  takeawayText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
    color: "#333",
  },
  modalFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    padding: 20,
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#F2F2F7",
  },
  readLaterButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F2F2F7",
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  readLaterText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#007AFF",
  },
  shareButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#007AFF",
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  shareButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  // Search Modal Styles
  searchOverlay: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  searchHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F7",
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: "#000",
    paddingVertical: 12,
  },
  closeSearchButton: {
    padding: 4,
  },
  searchResults: {
    flex: 1,
    padding: 16,
  },
  searchResultsTitle: {
    fontSize: 14,
    color: "#8E8E93",
    marginBottom: 16,
  },
  searchResultItem: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F7",
  },
  searchResultTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#000",
    marginBottom: 4,
  },
  searchResultCategory: {
    fontSize: 12,
    color: "#007AFF",
    marginBottom: 8,
  },
  searchResultSnippet: {
    fontSize: 14,
    color: "#8E8E93",
    lineHeight: 20,
  },
  // Skeleton Styles
  skeletonContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  skeletonSearch: {
    height: 48,
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
    marginBottom: 16,
  },
  skeletonCategories: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 24,
  },
  skeletonCategory: {
    width: 80,
    height: 40,
    backgroundColor: "#F2F2F7",
    borderRadius: 20,
  },
  skeletonArticles: {
    gap: 16,
  },
  skeletonArticle: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#F2F2F7",
  },
  skeletonArticleHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  skeletonBadge: {
    width: 60,
    height: 24,
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
  },
  skeletonBadgeSmall: {
    width: 50,
    height: 20,
    backgroundColor: "#F2F2F7",
    borderRadius: 10,
  },
  skeletonTitle: {
    height: 24,
    width: "80%",
    backgroundColor: "#F2F2F7",
    borderRadius: 6,
    marginBottom: 12,
  },
  skeletonMeta: {
    flexDirection: "row",
    gap: 16,
    marginBottom: 12,
  },
  skeletonMetaItem: {
    height: 14,
    width: 60,
    backgroundColor: "#F2F2F7",
    borderRadius: 4,
  },
  skeletonTags: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  skeletonTag: {
    height: 24,
    width: 50,
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
  },
  skeletonFooter: {
    height: 20,
    width: "40%",
    backgroundColor: "#F2F2F7",
    borderRadius: 4,
    marginTop: 16,
  },
});
