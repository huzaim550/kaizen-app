import 'dotenv/config';

export default {
  expo: {
    name: 'kaizen-app',
    slug: 'kaizen-app',
    version: '3.2.1',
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
    splash: {
      image: './assets/images/splash-img.png',
      resizeMode: 'contain',
      backgroundColor: '#161622',
      imageWidth: 500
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