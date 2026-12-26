import type { ExpoConfig } from 'expo/config';

// Adds the explicitly public logger credentials to the Expo runtime configuration.
export default ({ config }: { config: ExpoConfig }): ExpoConfig => ({
  ...config,
  extra: {
    ...config.extra,
    NEUP_LOGGER_PROJECT_ID: process.env.NEUP_LOGGER_PROJECT_ID,
    NEUP_LOGGER_INGEST_KEY: process.env.NEUP_LOGGER_INGEST_KEY,
  },
});
