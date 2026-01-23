import { Feather, Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Easing,
  FlatList,
  Image,
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../supa/supabase-client";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function ForumScreen() {
  const router = useRouter();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [newPost, setNewPost] = useState("");
  const [commentInputs, setCommentInputs] = useState({});
  const [replyInputs, setReplyInputs] = useState({});
  const [posting, setPosting] = useState(false);
  const [activeTab, setActiveTab] = useState("for-you");

  // Edit states for inline editing
  const [editingPostId, setEditingPostId] = useState(null);
  const [editContent, setEditContent] = useState("");
  const [currentUserId, setCurrentUserId] = useState(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  
  // Likes state
  const [likedPosts, setLikedPosts] = useState(new Set());
  const [likesCount, setLikesCount] = useState({});

  const flatListRef = useRef(null);
  const editInputRef = useRef(null);

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    loadPosts();
    setupRealtimeSubscriptions();

    // Animation on mount
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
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

    // Cleanup subscriptions on unmount
    return () => {
      const subscription = supabase.channel('forum_changes');
      subscription.unsubscribe();
    };
  }, []);

  // Real-time subscriptions setup
  const setupRealtimeSubscriptions = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      if (!userId) return;

      // Subscribe to new posts
      const postsChannel = supabase
        .channel('forum_posts')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'forum',
            filter: `user_id=neq.${userId}` // Don't subscribe to own posts (we handle those locally)
          },
          (payload) => {
            console.log('New post received:', payload);
            handleNewPost(payload.new);
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'forum',
          },
          (payload) => {
            console.log('Post updated:', payload);
            handlePostUpdate(payload.new);
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'DELETE',
            schema: 'public',
            table: 'forum',
          },
          (payload) => {
            console.log('Post deleted:', payload);
            handlePostDelete(payload.old.id);
          }
        )
        .subscribe();

      // Subscribe to new comments
      const commentsChannel = supabase
        .channel('forum_comments')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'comments',
          },
          async (payload) => {
            console.log('New comment:', payload);
            await handleNewComment(payload.new);
          }
        )
        .subscribe();

      // Subscribe to new replies
      const repliesChannel = supabase
        .channel('forum_replies')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'reply',
          },
          async (payload) => {
            console.log('New reply:', payload);
            await handleNewReply(payload.new);
          }
        )
        .subscribe();

      // Subscribe to likes
      const likesChannel = supabase
        .channel('forum_likes')
        .on(
          'postgres_changes',
          {
            event: '*', // Listen to all events (INSERT, DELETE)
            schema: 'public',
            table: 'forum_likes',
          },
          async (payload) => {
            console.log('Like event:', payload);
            await handleLikeUpdate(payload);
          }
        )
        .subscribe();

    } catch (error) {
      console.error('Error setting up real-time subscriptions:', error);
    }
  }, []);

  // Real-time handlers
  const handleNewPost = async (postData) => {
    try {
      // Fetch the user profile for the new post
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, avatar_url, username')
        .eq('id', postData.user_id)
        .single();

      const newPost = {
        ...postData,
        profiles: profile || {},
        comments: [],
        commentsLoaded: false,
        showComments: false,
        commentsCount: 0,
        likesCount: 0,
        userLiked: false
      };

      // Add to beginning of posts array
      setPosts(prev => [newPost, ...prev]);

      // Fetch like count for the new post
      fetchLikesCount(postData.id);
    } catch (error) {
      console.error('Error handling new post:', error);
    }
  };

  const handlePostUpdate = (updatedPost) => {
    setPosts(prev => prev.map(post => 
      post.id === updatedPost.id 
        ? { ...post, content: updatedPost.content }
        : post
    ));
  };

  const handlePostDelete = (postId) => {
    setPosts(prev => prev.filter(post => post.id !== postId));
  };

  const handleNewComment = async (commentData) => {
    try {
      // Fetch the user profile for the comment
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, avatar_url, username')
        .eq('id', commentData.user_id)
        .single();

      const newComment = {
        ...commentData,
        profiles: profile || {},
        replies: []
      };

      // Update the post's comments
      setPosts(prev => prev.map(post => {
        if (post.id === commentData.forum_id) {
          const updatedComments = [...(post.comments || []), newComment];
          return {
            ...post,
            comments: updatedComments,
            commentsCount: updatedComments.length
          };
        }
        return post;
      }));
    } catch (error) {
      console.error('Error handling new comment:', error);
    }
  };

  const handleNewReply = async (replyData) => {
    try {
      // Fetch the user profile for the reply
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, username')
        .eq('id', replyData.user_id)
        .single();

      const newReply = {
        ...replyData,
        profiles: profile || {}
      };

      // Find the post that contains this comment
      const { data: comment } = await supabase
        .from('comments')
        .select('forum_id')
        .eq('id', replyData.comment_id)
        .single();

      if (!comment) return;

      // Update the post's comments with the new reply
      setPosts(prev => prev.map(post => {
        if (post.id === comment.forum_id && post.comments) {
          const updatedComments = post.comments.map(comment => {
            if (comment.id === replyData.comment_id) {
              return {
                ...comment,
                replies: [...(comment.replies || []), newReply]
              };
            }
            return comment;
          });
          return { ...post, comments: updatedComments };
        }
        return post;
      }));
    } catch (error) {
      console.error('Error handling new reply:', error);
    }
  };

  const handleLikeUpdate = async (payload) => {
    const { eventType, new: newLike, old: oldLike } = payload;
    const postId = newLike?.forum_id || oldLike?.forum_id;

    if (!postId) return;

    // Update likes count
    fetchLikesCount(postId);

    // Update user's like status if it's the current user
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    
    if (userId && newLike?.user_id === userId) {
      if (eventType === 'INSERT') {
        setLikedPosts(prev => new Set([...prev, postId]));
      } else if (eventType === 'DELETE') {
        setLikedPosts(prev => {
          const newSet = new Set(prev);
          newSet.delete(postId);
          return newSet;
        });
      }
    }
  };

  const fetchLikesCount = async (postId) => {
    try {
      const { count, error } = await supabase
        .from('forum_likes')
        .select('id', { count: 'exact', head: true })
        .eq('forum_id', postId);

      if (!error) {
        setLikesCount(prev => ({
          ...prev,
          [postId]: count || 0
        }));
      }
    } catch (error) {
      console.error('Error fetching likes count:', error);
    }
  };

  const loadPosts = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) {
        router.replace("/screens/Login/Login");
        return;
      }

      // Store current user ID
      setCurrentUserId(userData.user.id);

      // Fetch posts with profiles
      const { data: postsData, error: postsError } = await supabase
        .from("forum")
        .select(
          `
          id,
          content,
          created_at,
          user_id,
          profiles(full_name, avatar_url, username)
        `
        )
        .order("created_at", { ascending: false })
        .limit(15);

      if (postsError) throw postsError;

      // Fetch likes for current user
      const { data: userLikes, error: likesError } = await supabase
        .from('forum_likes')
        .select('forum_id')
        .eq('user_id', userData.user.id);

      if (!likesError && userLikes) {
        const likedPostIds = new Set(userLikes.map(like => like.forum_id));
        setLikedPosts(likedPostIds);
      }

      // Fetch likes count for all posts
      const processedPosts = await Promise.all(
        (postsData || []).map(async (post) => {
          const { count } = await supabase
            .from('forum_likes')
            .select('id', { count: 'exact', head: true })
            .eq('forum_id', post.id);

          const { count: commentsCount } = await supabase
            .from('comments')
            .select('id', { count: 'exact', head: true })
            .eq('forum_id', post.id);

          return {
            ...post,
            comments: [],
            commentsLoaded: false,
            showComments: false,
            commentsCount: commentsCount || 0,
            likesCount: count || 0,
            userLiked: likedPosts.has(post.id)
          };
        })
      );

      setPosts(processedPosts);
      
      // Store likes count in state
      const likesCountMap = {};
      processedPosts.forEach(post => {
        likesCountMap[post.id] = post.likesCount;
      });
      setLikesCount(likesCountMap);

    } catch (error) {
      console.error("Failed loading posts:", error);
      Alert.alert("Error", "Failed to load posts. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadPosts();
  }, [loadPosts]);

  const handlePost = async () => {
    if (!newPost.trim() || posting) return;

    setPosting(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) return router.replace("/screens/Login/Login");

      const { data, error } = await supabase
        .from("forum")
        .insert({
          user_id: user.id,
          content: newPost.trim(),
        })
        .select()
        .single();

      if (error) throw error;

      // Get user profile for immediate display
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, avatar_url, username')
        .eq('id', user.id)
        .single();

      const newPostObj = {
        ...data,
        profiles: profile || {},
        comments: [],
        commentsLoaded: false,
        showComments: false,
        commentsCount: 0,
        likesCount: 0,
        userLiked: false
      };

      // Add to local state immediately
      setPosts(prev => [newPostObj, ...prev]);

      setNewPost("");
      Keyboard.dismiss();

      // Add subtle animation
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 0.98,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

    } catch (error) {
      Alert.alert("Post Failed", error.message || "Something went wrong");
    } finally {
      setPosting(false);
    }
  };

  // Like/Unlike functionality
  const handleLikePost = async (postId) => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) return;

      const isLiked = likedPosts.has(postId);

      if (isLiked) {
        // Unlike
        const { error } = await supabase
          .from('forum_likes')
          .delete()
          .eq('forum_id', postId)
          .eq('user_id', userData.user.id);

        if (!error) {
          setLikedPosts(prev => {
            const newSet = new Set(prev);
            newSet.delete(postId);
            return newSet;
          });
          setLikesCount(prev => ({
            ...prev,
            [postId]: Math.max((prev[postId] || 0) - 1, 0)
          }));
        }
      } else {
        // Like
        const { error } = await supabase
          .from('forum_likes')
          .insert({
            forum_id: postId,
            user_id: userData.user.id
          });

        if (!error) {
          setLikedPosts(prev => new Set([...prev, postId]));
          setLikesCount(prev => ({
            ...prev,
            [postId]: (prev[postId] || 0) + 1
          }));
        }
      }
    } catch (error) {
      console.error('Error toggling like:', error);
    }
  };

  // Function to start inline editing
  const startEditingPost = (post) => {
    setEditingPostId(post.id);
    setEditContent(post.content);
    // Focus the input after a short delay
    setTimeout(() => {
      editInputRef.current?.focus();
    }, 100);
  };

  // Function to cancel editing
  const cancelEditing = () => {
    setEditingPostId(null);
    setEditContent("");
    Keyboard.dismiss();
  };

  // Function to save edited post
  const saveEditedPost = async () => {
    if (!editContent.trim() || !editingPostId) return;

    setIsSavingEdit(true);
    try {
      const { error } = await supabase
        .from("forum")
        .update({ content: editContent.trim() })
        .eq("id", editingPostId)
        .eq("user_id", currentUserId);

      if (error) throw error;

      // Update the post in local state
      setPosts((prev) =>
        prev.map((post) =>
          post.id === editingPostId
            ? { ...post, content: editContent.trim() }
            : post,
        ),
      );

      Alert.alert("Success", "Post updated successfully!");
      cancelEditing();
    } catch (error) {
      console.error("Error editing post:", error);
      Alert.alert("Error", "Failed to update post. Please try again.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Function to handle post deletion
  const handleDeletePost = (post) => {
    Alert.alert(
      "Delete Post",
      "Are you sure you want to delete this post? This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const { error } = await supabase
                .from("forum")
                .delete()
                .eq("id", post.id)
                .eq("user_id", currentUserId);

              if (error) throw error;

              // Remove post from local state
              setPosts((prev) => prev.filter((p) => p.id !== post.id));

              Alert.alert("Success", "Post deleted successfully!");
            } catch (error) {
              console.error("Error deleting post:", error);
              Alert.alert("Error", "Failed to delete post. Please try again.");
            }
          },
        },
      ],
    );
  };

  // Function to show post options menu (edit/delete for own posts)
  const showPostOptions = (post) => {
    const options = [];

    if (post.user_id === currentUserId) {
      options.push(
        { text: "Edit", onPress: () => startEditingPost(post) },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => handleDeletePost(post),
        },
      );
    } else {
      options.push({ text: "Report", style: "destructive" });
    }

    options.push({ text: "Cancel", style: "cancel" });

    Alert.alert("Post Options", "", options);
  };

  const toggleComments = async (postId) => {
    const post = posts.find((p) => p.id === postId);

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, showComments: !p.showComments } : p,
      ),
    );

    if (post && !post.commentsLoaded) {
      try {
        const { data, error } = await supabase
          .from("comments")
          .select(
            `
            id,
            content,
            created_at,
            user_id,
            profiles(full_name, avatar_url, username),
            replies:reply(
              id,
              content,
              created_at,
              user_id,
              profiles(full_name, username)
            )
          `,
          )
          .eq("forum_id", postId)
          .order("created_at", { ascending: true });

        if (error) throw error;

        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  comments: data || [],
                  commentsLoaded: true,
                  showComments: true,
                  commentsCount: (data || []).length,
                }
              : p,
          ),
        );
      } catch (error) {
        console.error("Failed loading comments:", error);
      }
    }
  };

  const postComment = async (postId) => {
    const content = (commentInputs[postId] || "").trim();
    if (!content) return;

    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) return router.replace("/screens/Login/Login");

      const { data, error } = await supabase
        .from("comments")
        .insert({ forum_id: postId, user_id: user.id, content })
        .select()
        .single();

      if (error) throw error;

      // Get user profile for immediate display
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, avatar_url, username')
        .eq('id', user.id)
        .single();

      const newComment = {
        ...data,
        profiles: profile || {},
        replies: []
      };

      setCommentInputs((prev) => ({ ...prev, [postId]: "" }));

      // Update local state immediately
      setPosts(prev => prev.map(post => {
        if (post.id === postId) {
          const updatedComments = [...(post.comments || []), newComment];
          return {
            ...post,
            comments: updatedComments,
            commentsCount: updatedComments.length,
            commentsLoaded: true,
            showComments: true
          };
        }
        return post;
      }));

    } catch (error) {
      console.error("Failed posting comment:", error);
      Alert.alert("Error", "Failed to post comment");
    }
  };

  const postReply = async (postId, commentId) => {
    const content = (replyInputs[commentId] || "").trim();
    if (!content) return;

    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) return router.replace("/screens/Login/Login");

      const { data, error } = await supabase
        .from("reply")
        .insert({ comment_id: commentId, user_id: user.id, content })
        .select()
        .single();

      if (error) throw error;

      // Get user profile for immediate display
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, username')
        .eq('id', user.id)
        .single();

      const newReply = {
        ...data,
        profiles: profile || {}
      };

      setReplyInputs((prev) => ({ ...prev, [commentId]: "" }));

      // Update local state immediately
      setPosts(prev => prev.map(post => {
        if (post.id === postId && post.comments) {
          const updatedComments = post.comments.map(comment => {
            if (comment.id === commentId) {
              return {
                ...comment,
                replies: [...(comment.replies || []), newReply]
              };
            }
            return comment;
          });
          return { ...post, comments: updatedComments };
        }
        return post;
      }));

    } catch (error) {
      console.error("Failed posting reply:", error);
    }
  };

  const formatTimeAgo = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);

    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
    if (seconds < 2592000) return `${Math.floor(seconds / 604800)}w`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const renderPost = ({ item }) => {
    const author = item.profiles || {};
    const username =
      author.username ||
      author.full_name?.toLowerCase().replace(/\s+/g, "") ||
      "user";

    // Check if current user is the post author
    const isCurrentUserPost = item.user_id === currentUserId;

    // Check if this post is being edited
    const isEditing = editingPostId === item.id;

    // Check if post is liked by current user
    const isLiked = likedPosts.has(item.id);
    const postLikesCount = likesCount[item.id] || 0;

    return (
      <Animated.View style={[styles.postCard, { opacity: fadeAnim }]}>
        {/* Post Header */}
        <View style={styles.postHeader}>
          <View style={styles.userInfo}>
            <View style={styles.avatarContainer}>
              {author.avatar_url ? (
                <Image
                  source={{ uri: author.avatar_url }}
                  style={styles.avatar}
                />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarText}>
                    {(author.full_name || "?").charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.userDetails}>
              <Text style={styles.username}>{author.full_name || "User"}</Text>
              <Text style={styles.userHandle}>
                @{username} • {formatTimeAgo(item.created_at)}
              </Text>
            </View>
          </View>
          {!isEditing && (
            <TouchableOpacity
              style={styles.moreButton}
              onPress={() => showPostOptions(item)}
            >
              <Ionicons name="ellipsis-horizontal" size={20} color="#8E8E93" />
            </TouchableOpacity>
          )}
        </View>

        {/* Post Content - Inline Editing */}
        {isEditing ? (
          <View style={styles.editContainer}>
            <TextInput
              ref={editInputRef}
              value={editContent}
              onChangeText={setEditContent}
              style={styles.editInput}
              placeholder="Edit your post..."
              placeholderTextColor="#999"
              multiline
              maxLength={280}
              textAlignVertical="top"
            />
            <View style={styles.editControls}>
              <TouchableOpacity
                style={styles.cancelEditButton}
                onPress={cancelEditing}
                disabled={isSavingEdit}
              >
                <Text style={styles.cancelEditText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.saveEditButton,
                  (!editContent.trim() || isSavingEdit) &&
                    styles.saveEditButtonDisabled,
                ]}
                onPress={saveEditedPost}
                disabled={!editContent.trim() || isSavingEdit}
              >
                {isSavingEdit ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={18} color="#FFF" />
                    <Text style={styles.saveEditText}>Save</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
            <Text style={styles.editCharCount}>
              {editContent.length}/280 characters
            </Text>
          </View>
        ) : (
          <Text style={styles.postContent}>{item.content}</Text>
        )}

        {/* Post Actions (hidden while editing) */}
        {!isEditing && (
          <View style={styles.postActions}>
            {/* Like Button */}
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => handleLikePost(item.id)}
            >
              <Ionicons 
                name={isLiked ? "heart" : "heart-outline"} 
                size={22} 
                color={isLiked ? "#FF375F" : "#8E8E93"} 
              />
              <Text style={[styles.actionText, isLiked && styles.likedText]}>
                {postLikesCount}
              </Text>
            </TouchableOpacity>

            {/* Comment Button */}
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => toggleComments(item.id)}
            >
              <Feather name="message-circle" size={22} color="#8E8E93" />
              <Text style={styles.actionText}>
                {item.commentsCount || 0}
              </Text>
            </TouchableOpacity>

            {/* Bookmark Button */}
            <TouchableOpacity
              style={[styles.actionButton, { marginLeft: "auto" }]}
            >
              <Feather name="bookmark" size={22} color="#8E8E93" />
            </TouchableOpacity>
          </View>
        )}

        {/* Comments Section (hidden while editing) */}
        {!isEditing && item.showComments && (
          <View style={styles.commentsSection}>
            {/* Comments List */}
            {item.comments?.slice(0, 2).map((comment) => (
              <View key={comment.id} style={styles.commentItem}>
                <View style={styles.commentAvatar}>
                  {comment.profiles?.avatar_url ? (
                    <Image
                      source={{ uri: comment.profiles.avatar_url }}
                      style={styles.commentAvatarImage}
                    />
                  ) : (
                    <View style={styles.commentAvatarPlaceholder}>
                      <Text style={styles.commentAvatarText}>
                        {(comment.profiles?.full_name || "?")
                          .charAt(0)
                          .toUpperCase()}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.commentContent}>
                  <View style={styles.commentHeader}>
                    <Text style={styles.commentUsername}>
                      {comment.profiles?.full_name || "User"}
                    </Text>
                    <Text style={styles.commentTime}>
                      {formatTimeAgo(comment.created_at)}
                    </Text>
                  </View>
                  <Text style={styles.commentText}>{comment.content}</Text>

                  {/* Replies (show first reply only) */}
                  {comment.replies && comment.replies.length > 0 && (
                    <View style={styles.replyItem}>
                      <Text style={styles.replyText}>
                        {comment.replies[0].profiles?.full_name}:{" "}
                        {comment.replies[0].content}
                      </Text>
                      {comment.replies.length > 1 && (
                        <Text style={styles.moreReplies}>
                          View {comment.replies.length - 1} more replies
                        </Text>
                      )}
                    </View>
                  )}

                  {/* Reply Input */}
                  <View style={styles.replyInputContainer}>
                    <TextInput
                      value={replyInputs[comment.id] || ""}
                      onChangeText={(text) =>
                        setReplyInputs((prev) => ({
                          ...prev,
                          [comment.id]: text,
                        }))
                      }
                      placeholder="Reply..."
                      style={styles.replyInput}
                      placeholderTextColor="#999"
                    />
                    <TouchableOpacity
                      style={[
                        styles.replySendButton,
                        !replyInputs[comment.id]?.trim() &&
                          styles.replySendButtonDisabled,
                      ]}
                      onPress={() => postReply(item.id, comment.id)}
                      disabled={!replyInputs[comment.id]?.trim()}
                    >
                      <Feather
                        name="send"
                        size={16}
                        color={
                          replyInputs[comment.id]?.trim() ? "#7A2CFF" : "#CCC"
                        }
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}

            {/* View all comments link */}
            {item.comments && item.comments.length > 2 && (
              <TouchableOpacity style={styles.viewAllComments}>
                <Text style={styles.viewAllCommentsText}>
                  View all {item.comments.length} comments
                </Text>
              </TouchableOpacity>
            )}

            {/* Add Comment Input */}
            <View style={styles.addCommentContainer}>
              <View style={styles.commentInputWrapper}>
                <TextInput
                  value={commentInputs[item.id] || ""}
                  onChangeText={(text) =>
                    setCommentInputs((prev) => ({ ...prev, [item.id]: text }))
                  }
                  placeholder="Add a comment..."
                  style={styles.commentInput}
                  placeholderTextColor="#999"
                  multiline
                />
                <TouchableOpacity
                  style={[
                    styles.commentSendButton,
                    !commentInputs[item.id]?.trim() &&
                      styles.commentSendButtonDisabled,
                  ]}
                  onPress={() => postComment(item.id)}
                  disabled={!commentInputs[item.id]?.trim()}
                >
                  <Feather
                    name="send"
                    size={20}
                    color={commentInputs[item.id]?.trim() ? "#7A2CFF" : "#CCC"}
                  />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </Animated.View>
    );
  };

  const renderCreatePost = () => (
    <Animated.View
      style={[
        styles.createPostContainer,
        {
          opacity: fadeAnim,
          transform: [{ scale: scaleAnim }],
        },
      ]}
    >
      <View style={styles.createPostContent}>
        <View style={styles.createPostUser}>
          <View style={styles.createPostAvatar}>
            <Ionicons name="person-circle" size={40} color="#7A2CFF" />
          </View>
          <View style={styles.createPostTextContainer}>
            <Text style={styles.createPostPrompt}>What's on your mind?</Text>
            <Text style={styles.createPostHint}>
              Share your thoughts with the community
            </Text>
          </View>
        </View>

        <View style={styles.createPostInputWrapper}>
          <TextInput
            value={newPost}
            onChangeText={setNewPost}
            placeholder="Start typing..."
            style={styles.createPostInput}
            placeholderTextColor="#8E8E93"
            multiline
            maxLength={280}
          />

          <View style={styles.createPostFooter}>
            <View style={styles.charCount}>
              <Text style={styles.charCountText}>{280 - newPost.length}</Text>
            </View>
            <TouchableOpacity
              style={[
                styles.postButton,
                (!newPost.trim() || posting) && styles.postButtonDisabled,
              ]}
              onPress={handlePost}
              disabled={!newPost.trim() || posting}
            >
              {posting ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <>
                  <Ionicons name="send" size={18} color="#FFF" />
                  <Text style={styles.postButtonText}>Post</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.createPostActions}></View>
      </View>
    </Animated.View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#7A2CFF" />
        <Text style={styles.loadingText}>Loading community...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        ref={flatListRef}
        data={posts}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderPost}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={<>{renderCreatePost()}</>}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Feather name="message-square" size={80} color="#E5E5EA" />
            <Text style={styles.emptyStateTitle}>No posts yet</Text>
            <Text style={styles.emptyStateSubtitle}>
              Be the first to share your thoughts!
            </Text>
            <TouchableOpacity
              style={styles.emptyStateButton}
              onPress={() => {
                // Focus on new post input
                // You might need to use ref to focus
              }}
            >
              <Feather name="edit-2" size={18} color="#FFF" />
              <Text style={styles.emptyStateButtonText}>Create First Post</Text>
            </TouchableOpacity>
          </View>
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#7A2CFF"]}
            tintColor="#7A2CFF"
            progressViewOffset={50}
          />
        }
        onEndReached={() => console.log("Load more")}
        onEndReachedThreshold={0.3}
      />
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
    backgroundColor: "#FFFFFF",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: "#8E8E93",
    fontWeight: "500",
  },
  listContent: {
    paddingBottom: 100,
  },
  createPostContainer: {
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
  createPostContent: {
    padding: 16,
  },
  createPostUser: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  createPostAvatar: {
    marginRight: 12,
  },
  createPostTextContainer: {
    flex: 1,
  },
  createPostPrompt: {
    fontSize: 16,
    fontWeight: "600",
    color: "#000",
    marginBottom: 4,
  },
  createPostHint: {
    fontSize: 14,
    color: "#8E8E93",
  },
  createPostInputWrapper: {
    marginBottom: 16,
  },
  createPostInput: {
    fontSize: 16,
    color: "#000",
    minHeight: 60,
    maxHeight: 120,
    lineHeight: 22,
  },
  createPostFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F2F2F7",
  },
  charCount: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "#F2F2F7",
  },
  charCountText: {
    fontSize: 12,
    color: "#8E8E93",
    fontWeight: "600",
  },
  postButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#7A2CFF",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 8,
  },
  postButtonDisabled: {
    backgroundColor: "#F2F2F7",
  },
  postButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 14,
  },
  postCard: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginBottom: 16,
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
  postHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  avatarContainer: {
    marginRight: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#F2F2F7",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    color: "#007AFF",
    fontSize: 18,
    fontWeight: "700",
  },
  userDetails: {
    flex: 1,
  },
  username: {
    fontSize: 15,
    fontWeight: "700",
    color: "#000",
    marginBottom: 2,
  },
  userHandle: {
    fontSize: 13,
    color: "#8E8E93",
  },
  moreButton: {
    padding: 4,
  },
  postContent: {
    fontSize: 15,
    lineHeight: 22,
    color: "#000",
    marginBottom: 12,
  },
  // Inline Edit Styles
  editContainer: {
    marginBottom: 12,
  },
  editInput: {
    fontSize: 15,
    lineHeight: 22,
    color: "#000",
    backgroundColor: "#F8F8F8",
    borderRadius: 8,
    padding: 12,
    minHeight: 80,
    borderWidth: 1,
    borderColor: "#E5E5EA",
    marginBottom: 12,
  },
  editControls: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginBottom: 8,
  },
  cancelEditButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#F2F2F7",
  },
  cancelEditText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#666",
  },
  saveEditButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#7A2CFF",
    gap: 6,
  },
  saveEditButtonDisabled: {
    backgroundColor: "#CCC",
  },
  saveEditText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  editCharCount: {
    fontSize: 12,
    color: "#8E8E93",
    textAlign: "right",
  },
  postActions: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F2F2F7",
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginRight: 20,
    paddingVertical: 4,
  },
  actionText: {
    fontSize: 13,
    color: "#8E8E93",
    fontWeight: "500",
  },
  likedText: {
    color: "#FF375F",
  },
  commentsSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F2F2F7",
  },
  commentItem: {
    flexDirection: "row",
    marginBottom: 16,
  },
  commentAvatar: {
    marginRight: 12,
  },
  commentAvatarImage: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  commentAvatarPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F2F2F7",
    justifyContent: "center",
    alignItems: "center",
  },
  commentAvatarText: {
    fontSize: 14,
    color: "#8E8E93",
    fontWeight: "600",
  },
  commentContent: {
    flex: 1,
  },
  commentHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
    gap: 8,
  },
  commentUsername: {
    fontSize: 14,
    fontWeight: "600",
    color: "#000",
  },
  commentTime: {
    fontSize: 12,
    color: "#8E8E93",
  },
  commentText: {
    fontSize: 14,
    color: "#000",
    lineHeight: 20,
    marginBottom: 8,
  },
  replyItem: {
    marginBottom: 8,
  },
  replyText: {
    fontSize: 14,
    color: "#8E8E93",
    lineHeight: 20,
  },
  moreReplies: {
    fontSize: 13,
    color: "#7A2CFF",
    fontWeight: "500",
    marginTop: 4,
  },
  replyInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
  },
  replyInput: {
    flex: 1,
    backgroundColor: "#F2F2F7",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    marginRight: 8,
    color: "#000",
  },
  replySendButton: {
    padding: 8,
  },
  replySendButtonDisabled: {
    opacity: 0.5,
  },
  viewAllComments: {
    marginBottom: 12,
  },
  viewAllCommentsText: {
    fontSize: 14,
    color: "#8E8E93",
    fontWeight: "500",
  },
  addCommentContainer: {
    marginTop: 8,
  },
  commentInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F2F2F7",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  commentInput: {
    flex: 1,
    fontSize: 14,
    color: "#000",
    maxHeight: 80,
    marginRight: 8,
  },
  commentSendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F2F2F7",
    justifyContent: "center",
    alignItems: "center",
  },
  commentSendButtonDisabled: {
    opacity: 0.5,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyStateTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#000",
    marginTop: 24,
    marginBottom: 8,
  },
  emptyStateSubtitle: {
    fontSize: 16,
    color: "#8E8E93",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 24,
  },
  emptyStateButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#7A2CFF",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  emptyStateButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 16,
  },
});