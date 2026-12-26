import { CollapsibleHeaderScrollView } from '../../components/layout/collapsible-header-scroll-view';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';

type SavedRecording = {
  id: string;
  uri: string;
  createdAt: string;
  durationSeconds: number;
};

const RECORDINGS_KEY = '@neupapp/recordings';
const DOCUMENT_RECORDING_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, directory: 'document' as const };

// Records audio on this device and lists saved recordings for playback.
export default function RecorderPage() {
  const router = useRouter();
  const recorder = useAudioRecorder(DOCUMENT_RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder);
  const [recordings, setRecordings] = useState<SavedRecording[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  const recordingStartedAt = useRef<number | null>(null);

  useEffect(() => {
    void loadRecordings();
    void setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }).catch(() => {
      setMessage('Audio is unavailable on this device.');
    });
  }, []);

  // Loads saved recording metadata from local storage.
  async function loadRecordings() {
    try {
      const savedValue = await AsyncStorage.getItem(RECORDINGS_KEY);
      const savedRecordings = savedValue ? JSON.parse(savedValue) as SavedRecording[] : [];
      setRecordings(savedRecordings.filter((recording) => Boolean(recording.uri)));
    } catch {
      setMessage('Saved recordings could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }

  // Requests microphone access, prepares the recorder, and starts a new capture.
  async function startRecording() {
    setMessage('');
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setMessage('Microphone permission is needed to record audio.');
        return;
      }

      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recordingStartedAt.current = Date.now();
      recorder.record();
    } catch {
      setMessage('Could not start recording. Check microphone permission and try again.');
    }
  }

  // Stops the current capture and saves its persistent file location locally.
  async function stopRecording() {
    setIsSaving(true);
    setMessage('');
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) throw new Error('The recording file was not created.');

      const recording: SavedRecording = {
        id: `${Date.now()}`,
        uri,
        createdAt: new Date().toISOString(),
        durationSeconds: Math.max(1, Math.round((Date.now() - (recordingStartedAt.current ?? Date.now())) / 1000)),
      };
      const nextRecordings = [recording, ...recordings];
      await AsyncStorage.setItem(RECORDINGS_KEY, JSON.stringify(nextRecordings));
      setRecordings(nextRecordings);
      recordingStartedAt.current = null;
    } catch {
      setMessage('The recording could not be saved. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={10}>
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.title}>Recorder</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.recorderCard}>
          <View style={[styles.micIcon, recorderState.isRecording && styles.micIconRecording]}>
            <Text name="regular" style={styles.micGlyph}>{recorderState.isRecording ? '●' : '◉'}</Text>
          </View>
          <Text name="title2" style={styles.recorderTitle}>
            {recorderState.isRecording ? 'Recording in progress' : 'Record a new audio clip'}
          </Text>
          <Text name="regular" style={styles.recorderHint}>
            {recorderState.isRecording ? formatDuration(recorderState.durationMillis / 1000) : 'Recordings are saved on this device.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={recorderState.isRecording ? 'Stop recording' : 'Start recording'}
            disabled={isSaving}
            onPress={() => void (recorderState.isRecording ? stopRecording() : startRecording())}
            style={({ pressed }) => [styles.recordButton, recorderState.isRecording && styles.stopButton, pressed && styles.buttonPressed, isSaving && styles.buttonDisabled]}
          >
            <Text name="title3" style={styles.recordButtonText}>
              {isSaving ? 'Saving…' : recorderState.isRecording ? 'Stop recording' : 'Start recording'}
            </Text>
          </Pressable>
        </View>

        {message ? <Text name="regular" style={styles.message}>{message}</Text> : null}

        <View style={styles.sectionHeader}>
          <Text name="title2" style={styles.sectionTitle}>Your recordings</Text>
          <Text name="regular" style={styles.count}>{recordings.length}</Text>
        </View>

        {isLoading ? (
          <Text name="regular" style={styles.emptyText}>Loading recordings…</Text>
        ) : recordings.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text name="regular" style={styles.emptyGlyph}>♫</Text>
            <Text name="title3" style={styles.emptyTitle}>No recordings yet</Text>
            <Text name="regular" style={styles.emptyText}>Your saved audio clips will appear here.</Text>
          </View>
        ) : (
          <View style={styles.recordingList}>
            {recordings.map((recording) => (
              <RecordingRow key={recording.id} recording={recording} />
            ))}
          </View>
        )}
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Plays one saved recording and displays its capture date and duration.
function RecordingRow({ recording }: { recording: SavedRecording }) {
  const player = useAudioPlayer(recording.uri);
  const playerStatus = useAudioPlayerStatus(player);

  return (
    <View style={styles.recordingRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playerStatus.playing ? 'Pause recording' : 'Play recording'}
        onPress={() => playerStatus.playing ? player.pause() : player.play()}
        style={styles.playButton}
      >
        <Text name="regular" style={styles.playGlyph}>{playerStatus.playing ? 'Ⅱ' : '▶'}</Text>
      </Pressable>
      <View style={styles.recordingCopy}>
        <Text name="title3" style={styles.recordingName} numberOfLines={1}>
          Recording · {formatRecordingDate(recording.createdAt)}
        </Text>
        <Text name="regular" style={styles.recordingMeta}>
          {formatDuration(recording.durationSeconds)} · {formatDateTime(recording.createdAt)}
        </Text>
      </View>
    </View>
  );
}

// Formats an elapsed duration as minutes and seconds.
function formatDuration(durationSeconds: number) {
  const totalSeconds = Math.max(0, Math.floor(durationSeconds));
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

// Formats a recording name date for the local device timezone.
function formatRecordingDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// Formats the recording creation time for the local device timezone.
function formatDateTime(value: string) {
  return new Date(value).toLocaleString(undefined, { hour: 'numeric', minute: '2-digit' });
}

// Styles the on-device audio recording and playback interface.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, gap: 14 },
  backIcon: { color: '#173d35', fontSize: 32, lineHeight: 36 },
  title: { color: '#173d35' },
  content: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 32 },
  recorderCard: { alignItems: 'center', padding: 22, borderRadius: 22, backgroundColor: '#f7f9f7' },
  micIcon: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: '#eaf2e3' },
  micIconRecording: { backgroundColor: '#fae8e6' },
  micGlyph: { color: '#173d35', fontSize: 30 },
  recorderTitle: { color: '#173d35', textAlign: 'center', marginTop: 16 },
  recorderHint: { color: '#70817c', fontSize: 13, marginTop: 6 },
  recordButton: { minWidth: 190, minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 20, borderRadius: 15, backgroundColor: '#173d35' },
  stopButton: { backgroundColor: '#a33c32' },
  buttonPressed: { opacity: 0.78 },
  buttonDisabled: { opacity: 0.55 },
  recordButtonText: { color: '#fff' },
  message: { color: '#a33c32', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 30, marginBottom: 12 },
  sectionTitle: { flex: 1, color: '#173d35' },
  count: { color: '#70817c', fontSize: 13 },
  emptyCard: { alignItems: 'center', padding: 24, borderRadius: 18, backgroundColor: '#f7f9f7' },
  emptyGlyph: { color: '#81918b', fontSize: 28 },
  emptyTitle: { color: '#173d35', marginTop: 10 },
  emptyText: { color: '#70817c', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6 },
  recordingList: { gap: 10 },
  recordingRow: { minHeight: 74, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16, backgroundColor: '#f7f9f7' },
  playButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#eaf2e3' },
  playGlyph: { color: '#173d35', fontSize: 18 },
  recordingCopy: { flex: 1, minWidth: 0, marginLeft: 12 },
  recordingName: { color: '#173d35', fontSize: 14 },
  recordingMeta: { color: '#70817c', fontSize: 12, marginTop: 4 },
});
