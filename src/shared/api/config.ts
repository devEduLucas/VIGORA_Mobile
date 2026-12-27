import { Platform } from "react-native";
import { normalizeApiBaseUrl } from "./normalizeApiBaseUrl";

const defaultUrl =
  Platform.OS === "android"
    ? "http://10.0.2.2:8080"
    : "http://localhost:8080";

export const API_BASE_URL = normalizeApiBaseUrl(
  process.env.EXPO_PUBLIC_API_URL,
  defaultUrl
);
