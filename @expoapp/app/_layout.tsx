import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import { getDatabase } from '../database';
import { AuthSessionProvider } from '@neup/auth/AuthSessionProvider';

// Provides native routing and safe areas to every app page.
export default function RootLayout() {
  const [databaseReady, setDatabaseReady] = useState(false);
  const [databaseError, setDatabaseError] = useState(false);
  const [fontsLoaded] = useFonts({
    'outfit.regular.ttf': require('../@base/fonts/outfit.regular.ttf'),
    'outfit.medium.ttf': require('../@base/fonts/outfit.medium.ttf'),
    'outfit.semibold.ttf': require('../@base/fonts/outfit.semibold.ttf'),
    'outfit.bold.ttf': require('../@base/fonts/outfit.bold.ttf'),
  });

  useEffect(() => {
    let active = true;

    getDatabase()
      .then(() => {
        if (active) setDatabaseReady(true);
      })
      .catch(() => {
        if (active) setDatabaseError(true);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!fontsLoaded || (!databaseReady && !databaseError)) return null;

  if (databaseError) {
    throw new Error('The local app database could not be initialized.');
  }

  return (
    <SafeAreaProvider>
      <AuthSessionProvider authRoute="/auth" successRoute="/">
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="auth" />
          <Stack.Screen name="search" />
          <Stack.Screen name="my-devices" />
          <Stack.Screen name="devices/[identifier]" />
          <Stack.Screen name="bluetooth-devices" />
          <Stack.Screen name="profile/devices/[id]" />
          <Stack.Screen name="connectivity" />
          <Stack.Screen name="connectivity/add" />
        </Stack>
      </AuthSessionProvider>
    </SafeAreaProvider>
  );
}
