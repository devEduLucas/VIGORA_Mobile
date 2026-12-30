import type { ConfigContext, ExpoConfig } from "expo/config";

const GOOGLE_SIGN_IN_PLUGIN = "@react-native-google-signin/google-signin";
const APP_ICON = "./assets/icon.png";
const ANDROID_ICON_FOREGROUND = "./assets/android-icon-foreground.png";
const ANDROID_ICON_MONOCHROME = "./assets/android-icon-monochrome.png";
const WEB_FAVICON = "./assets/favicon.png";
const BRAND_BACKGROUND = "#07100B";

export default ({ config }: ConfigContext): ExpoConfig => {
  const iosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME?.trim();
  const existingPlugins = (config.plugins ?? []).filter((plugin) => {
    const pluginName = typeof plugin === "string" ? plugin : plugin[0];
    return pluginName !== GOOGLE_SIGN_IN_PLUGIN;
  });

  // The Android native module is autolinked. The config plugin is only needed
  // on iOS to register the reversed client ID URL scheme. Supplying options
  // avoids the plugin's Firebase/google-services.json configuration path.
  const plugins: ExpoConfig["plugins"] = iosUrlScheme
    ? [
        ...existingPlugins,
        [GOOGLE_SIGN_IN_PLUGIN, { iosUrlScheme }],
      ]
    : existingPlugins;

  return {
    ...config,
    name: config.name ?? "VIGORA",
    slug: config.slug ?? "vigora-mobile",
    icon: APP_ICON,
    ios: {
      ...config.ios,
      icon: APP_ICON,
    },
    android: {
      ...config.android,
      icon: APP_ICON,
      adaptiveIcon: {
        ...config.android?.adaptiveIcon,
        backgroundColor: BRAND_BACKGROUND,
        foregroundImage: ANDROID_ICON_FOREGROUND,
        monochromeImage: ANDROID_ICON_MONOCHROME,
      },
    },
    web: {
      ...config.web,
      favicon: WEB_FAVICON,
    },
    plugins,
  };
};
