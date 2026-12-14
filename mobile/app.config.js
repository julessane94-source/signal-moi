export default {
  owner: 'julessane94',
  expo: {
    name: 'Signal Moi',
    slug: 'signal-moi-mobile',
    scheme: 'signalmoi',
    version: '0.1.24',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    jsEngine: 'hermes',
    assetBundlePatterns: ['**/*'],
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'sn.signalmoi.mobile',
      buildNumber: '17',
      config: {
        usesNonExemptEncryption: false
      },
      infoPlist: {
        NSCameraUsageDescription: 'Signal Moi utilise la caméra pour envoyer une preuve ou lancer un direct.',
        NSMicrophoneUsageDescription: 'Signal Moi utilise le micro pendant les directs citoyens.',
        NSLocationWhenInUseUsageDescription: 'Signal Moi utilise votre position pour localiser les signalements.',
        NSPhotoLibraryUsageDescription: 'Signal Moi utilise vos photos et vidéos comme preuves de signalement.',
        NSPhotoLibraryAddUsageDescription: 'Signal Moi peut enregistrer une preuve avec votre autorisation.'
      }
    },
    android: {
      package: 'sn.signalmoi.mobile',
      versionCode: 25,
      permissions: [
        'ACCESS_FINE_LOCATION',
        'ACCESS_COARSE_LOCATION',
        'CAMERA',
        'RECORD_AUDIO',
        'POST_NOTIFICATIONS'
      ],
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#35163D'
      }
    },
    plugins: [
      [
        'expo-location',
        {
          locationWhenInUsePermission: 'Signal Moi utilise votre position pour localiser les signalements.'
        }
      ],
      [
        'expo-camera',
        {
          cameraPermission: 'Signal Moi utilise la caméra pour prendre des photos des incidents.'
        }
      ],
      [
        'expo-notifications',
        {
          color: '#5B2A63',
          enableBackgroundRemoteNotifications: true
        }
      ],
      'expo-asset',
      'expo-sharing',
      'expo-web-browser'
    ],
    extra: {
      apiUrl: process.env.EXPO_PUBLIC_API_URL || 'https://signal-moi-backend.onrender.com/api',
      socketUrl: process.env.EXPO_PUBLIC_SOCKET_URL || 'https://signal-moi-backend.onrender.com',
      eas: { projectId: 'cbf843a4-2b7e-4586-a992-13953f64c1c2' }
    }
  }
}
