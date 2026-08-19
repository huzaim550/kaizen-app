import 'dotenv/config';

export default {
  expo: {
    name: 'Manzar',
    slug: 'kaizen-app',
    version: '4.0.0',
    orientation: 'portrait',
    icon: './assets/images/splash-icon.png',
    scheme: 'kaizen',
    userInterfaceStyle: 'dark',
    newArchEnabled: true,
    platforms: ['ios', 'android'],
    ios: {
      supportsTablet: true,
      userInterfaceStyle: 'dark',
      bundleIdentifier: 'com.serenebrew.kaizen',
      statusBar: {
        barStyle: 'light-content'
      },
      config: {
        usesNonExemptEncryption: false
      }
    },
    android: {
      package: 'com.serenebrew.kaizen',
      // googleServicesFile: './google-services.json', // TODO: re-enable once you download the real file from Firebase Console (needed for push notifications only)
      adaptiveIcon: {
        foregroundImage: './assets/images/adaptive-icon.png',
        backgroundColor: '#161622'
      },
      userInterfaceStyle: 'dark',
      navigationBar: {
        backgroundColor: '#161622',
        barStyle: 'light-content',
        visible: true
      },
      statusBar: {
        backgroundColor: '#161622',
        barStyle: 'light-content'
      },
      intentFilters: [
        {
          action: "VIEW",
          autoVerify: true,
          data: [
            {
              scheme: "kaizen",
              host: "auth/callback"
            }
          ],
          category: ["BROWSABLE", "DEFAULT"]
        }
      ]
    },
    plugins: [
      'expo-router',
      'expo-asset',
      [
        'expo-system-ui',
        {
          userInterfaceStyle: 'dark',
          backgroundColor: '#161622'
        }
      ],
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash-img.png',
          imageResizeMode: 'contain',
          backgroundColor: '#161622',
          imageWidth: 500
        }
      ],
      [
        'expo-notifications',
        {
          icon: './assets/images/icon.png',
          color: '#161622',
          sounds: [],
          // android: {
          //   useNextNotificationsApi: true,
          //   googleServicesFile: './google-services.json', // TODO: re-enable once you download the real file from Firebase Console
          // }
        }
      ],
      [
        'react-native-google-mobile-ads',
        {
          // Falls back to Google's public *test* app ids, which need no AdMob
          // account. Set the real ones in .env before a release build.
          androidAppId: process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID || 'ca-app-pub-3940256099942544~3347511713',
          iosAppId: process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID || 'ca-app-pub-3940256099942544~1458002511'
        }
      ]
    ],
    extra: {
      eas: {
        projectId: process.env.EAS_PROJECT_ID
      },
      // Development flag - true in dev builds, false in production
      isDevelopment: process.env.APP_ENV === 'development'
    },
    experiments: {
      typedRoutes: true
    },
    development: {
      developmentClient: true
    },
    runtimeVersion: {
      policy: "sdkVersion"
    },
    updates: process.env.APP_ENV === 'development' ? { enabled: false } : {
      url: "https://u.expo.dev/" + process.env.EAS_PROJECT_ID
    }
  }
};