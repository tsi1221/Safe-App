import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import {
  Dimensions,
  ImageBackground,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useRouter } from "expo-router";

const { width } = Dimensions.get("window");

export default function Onboarding() {
  const [index, setIndex] = useState(0);
  const router = useRouter();

  const slides = [
    {
      title: "Welcome to \nTILA’s Safe App",
      subtitle: "Enhancing your security and safety in every situation.",
      image: require("../../../assets/images/istockphoto-1372910604-612x612.jpg"),
    },
    {
      title: "Ready to Help \nAnytime, Anywhere",
      subtitle: "Your safety and security are our absolute priority.",
      image: require("../../../assets/images/image.png"),
    },
    {
      title: "Sharing Your \nLocation Wisely",
      subtitle: "Consent-based sharing designed to keep you protected.",
      image: require("../../../assets/images/logoimage.png"),
    },
  ];

  const isLastSlide = index === slides.length - 1;

  const handleNext = () => {
    if (index < slides.length - 1) setIndex(index + 1);
  };

  const handleBack = () => {
    if (index > 0) setIndex(index - 1);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* BACKGROUND IMAGE */}
      <ImageBackground
        source={slides[index].image}
        style={{ width: width, height: "100%", position: "absolute" }}
        resizeMode="cover"
      >
        <LinearGradient
          colors={["rgba(0,0,0,0.1)", "rgba(0,0,0,0.5)", "rgba(0,0,0,0.9)"]}
          style={{ width: width, height: "100%", position: "absolute" }}
        />
      </ImageBackground>

      <SafeAreaView style={styles.safeArea}>
        {/* HEADER */}
        <View style={styles.header}>
          {index > 0 ? (
            <TouchableOpacity onPress={handleBack} style={styles.iconBtn}>
              <Ionicons name="chevron-back" size={24} color="#fff" />
            </TouchableOpacity>
          ) : (
            <View />
          )}

          {!isLastSlide && (
            <TouchableOpacity onPress={() => setIndex(slides.length - 1)}>
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* MIDDLE CONTENT */}
        <View style={styles.content}>
          <Text style={styles.title}>{slides[index].title}</Text>
          <Text style={styles.subtitle}>{slides[index].subtitle}</Text>
        </View>

        {/* FOOTER AREA */}
        <View style={styles.footer}>
          {/* PAGINATION DOTS */}
          <View
            style={[
              styles.pagination,
              isLastSlide && styles.paginationCentered,
            ]}
          >
            {slides.map((_, i) => (
              <View
                key={i}
                style={[styles.dot, i === index ? styles.activeDot : null]}
              />
            ))}
          </View>

          {/* DYNAMIC BUTTONS */}
          {!isLastSlide ? (
            <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
              <Ionicons name="arrow-forward" size={24} color="#7A2CFF" />
            </TouchableOpacity>
          ) : (
            <View style={styles.fullWidthButtonContainer}>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => router.push("../Account/account")}
              >
                <Text style={styles.primaryBtnText}>Create Account</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => router.push("../Login/Login")}
              >
                <Text style={styles.secondaryBtnText}>Sign In</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "",
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    height: 60,
  },
  skipText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 16,
    fontWeight: "500",
  },
  iconBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  content: {
    flex: 1,
    justifyContent: "flex-end",
    paddingHorizontal: 30,
    paddingBottom: 40,
  },
  title: {
    fontSize: 36,
    fontWeight: "800",
    color: "#fff",
    lineHeight: 42,
    marginBottom: 15,
  },
  subtitle: {
    fontSize: 18,
    color: "rgba(255,255,255,0.7)",
    lineHeight: 26,
    fontWeight: "400",
  },
  footer: {
    paddingHorizontal: 30,
    paddingBottom: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 120, // Ensures layout doesn't jump when buttons switch
  },
  pagination: {
    flexDirection: "row",
    alignItems: "center",
  },
  paginationCentered: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    justifyContent: "center",
    paddingTop: 10,
  },
  dot: {
    height: 6,
    width: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.3)",
    marginRight: 8,
  },
  activeDot: {
    width: 22,
    backgroundColor: "#fff",
  },
  nextBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  fullWidthButtonContainer: {
    width: "100%",
    marginTop: 20,
  },
  primaryBtn: {
    width: "100%",
    height: 58,
    backgroundColor: "#fff",
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  primaryBtnText: {
    color: "#7A2CFF",
    fontSize: 18,
    fontWeight: "700",
  },
  secondaryBtn: {
    width: "100%",
    height: 58,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  secondaryBtnText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "600",
  },
});
