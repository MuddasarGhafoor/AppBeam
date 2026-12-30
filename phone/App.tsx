import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { openLink } from './src/address';
import { AddressSheet } from './src/AddressSheet';
import { BeamMark } from './src/BeamMark';
import { Button } from './src/Button';
import { NewVersionCard } from './src/NewVersionCard';
import { PinSheet } from './src/PinSheet';
import { Scanner } from './src/Scanner';
import { isRunning, loadRecent, LockedError, ProblemError, readProject, saveRecent, type Project } from './src/projects';
import { useTheme } from './src/theme';
import { useNearby } from './src/useNearby';
import app from './app.json';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <Home />
    </SafeAreaProvider>
  );
}

function Home() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const nearby = useNearby();
  const [recent, setRecent] = useState(loadRecent);
  const [running, setRunning] = useState<string[]>([]);
  const [opening, setOpening] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'scan' | 'address' | null>(null);
  const [locked, setLocked] = useState<{ url: string; why: LockedError['why'] } | null>(null);

  // Some Wi-Fi networks block discovery. Projects opened before are asked directly,
  // so they still show up as running there.
  useEffect(() => {
    let current = true;
    const check = async () => {
      const answers = await Promise.all(recent.map(async (p) => ((await isRunning(p.url)) ? p.url : null)));
      if (current) setRunning(answers.filter((url) => url !== null));
    };
    check();
    const timer = setInterval(check, 5000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [recent]);

  const open = useCallback(async (url: string, typed?: string) => {
    // A PIN that worked before is sent again by itself.
    const saved = recent.find((p) => p.url === url)?.pin;
    const pin = typed ?? saved;
    setSheet(null);
    setProblem(null);
    setOpening(url);
    try {
      const project = await readProject(url, pin);
      setLocked(null);
      setRecent((list) => saveRecent([project, ...list.filter((p) => p.url !== url)]));
      await Linking.openURL(openLink(pin ? `${url}/?pin=${pin}` : url));
      // The project replaces this screen. If it fails, Expo shows the reason and comes back here.
    } catch (error) {
      // An old saved PIN is not a mistake of the person.
      if (error instanceof LockedError) return setLocked({ url, why: error.why === 'wrong' && !typed ? 'locked' : error.why });
      setLocked(null);
      setProblem(error instanceof ProblemError ? error.message : 'The project could not be opened. Try again.');
    } finally {
      setOpening(null);
    }
  }, [recent]);

  const nearbyUrls = nearby.map((p) => p.url);
  const ready = [...nearby, ...recent.filter((p) => running.includes(p.url) && !nearbyUrls.includes(p.url))];
  const earlier = recent.filter((p) => !ready.some((r) => r.url === p.url));

  return (
    <View style={[styles.fill, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <BeamMark size={56} searching={ready.length === 0} />
          <Text style={[styles.title, { color: theme.ink }]} accessibilityRole="header">
            AppBeam
          </Text>
        </View>

        {problem ? (
          <View style={[styles.card, styles.problem, { backgroundColor: theme.card, borderColor: theme.problem }]} accessibilityLiveRegion="polite">
            <Text style={[styles.text, { color: theme.ink }]}>{problem}</Text>
          </View>
        ) : null}

        <NewVersionCard />

        {ready.length ? (
          <Section title="Running now">
            {ready.map((p) => (
              <Row key={p.url} project={p} busy={opening === p.url} disabled={opening !== null} running onPress={() => open(p.url)} />
            ))}
          </Section>
        ) : (
          <View style={[styles.card, styles.empty, { backgroundColor: theme.card, borderColor: theme.line }]}>
            <Text style={[styles.heading, { color: theme.ink }]}>Looking for your project</Text>
            <Text style={[styles.text, { color: theme.soft }]}>
              Open the project's folder in the laptop's terminal and run:
            </Text>
            <Text style={[styles.command, { color: theme.ink, backgroundColor: theme.background }]}>beam</Text>
            <Text style={[styles.text, { color: theme.soft }]}>
              It appears here by itself when both devices are on the same Wi-Fi.
            </Text>
          </View>
        )}

        {earlier.length ? (
          <Section title="Opened before">
            {earlier.map((p) => (
              <Row
                key={p.url}
                project={p}
                busy={opening === p.url}
                disabled={opening !== null}
                onPress={() => open(p.url)}
                onRemove={() => setRecent((list) => saveRecent(list.filter((r) => r.url !== p.url)))}
              />
            ))}
          </Section>
        ) : null}

        <Text style={[styles.small, { color: theme.soft }]}>Version {app.expo.version}</Text>
      </ScrollView>

      <View style={[styles.actions, { borderColor: theme.line, backgroundColor: theme.background, paddingBottom: insets.bottom + 16 }]}>
        <Button quiet label="Type address" onPress={() => setSheet('address')} />
        <Button label="Scan code" onPress={() => setSheet('scan')} />
      </View>

      {sheet === 'scan' ? <Scanner onFound={open} onClose={() => setSheet(null)} /> : null}
      {locked ? (
        <PinSheet why={locked.why} busy={opening !== null} onPin={(pin) => open(locked.url, pin)} onClose={() => setLocked(null)} />
      ) : null}
      {sheet === 'address' ? <AddressSheet onFound={open} onClose={() => setSheet(null)} /> : null}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: theme.soft }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({
  project,
  running = false,
  busy,
  disabled,
  onPress,
  onRemove,
}: {
  project: Project;
  running?: boolean;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  onRemove?: () => void;
}) {
  const theme = useTheme();
  const address = project.url.replace(/^https?:\/\//, '');
  return (
    <View style={[styles.card, styles.row, { backgroundColor: theme.card, borderColor: theme.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${project.name}`}
        accessibilityState={{ busy, disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}>
        <View style={[styles.dot, running ? { backgroundColor: theme.good } : { borderWidth: 1.5, borderColor: theme.soft }]} />
        <View style={styles.fill}>
          <Text style={[styles.heading, { color: theme.ink }]} numberOfLines={1}>
            {project.name}
          </Text>
          <Text style={[styles.small, { color: theme.soft }]} numberOfLines={1}>
            {project.laptop ? `${project.laptop}, ${address}` : address}
          </Text>
        </View>
        {busy ? <ActivityIndicator color={theme.ink} /> : null}
      </Pressable>
      {onRemove && !busy ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${project.name} from this list`}
          onPress={onRemove}
          style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
          <Text style={[styles.small, { color: theme.soft }]}>Remove</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 20, gap: 24 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8 },
  title: { fontSize: 36, fontWeight: '800', letterSpacing: -0.8 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '600' },
  card: { borderWidth: 1, borderRadius: 16 },
  problem: { padding: 16 },
  empty: { padding: 20, gap: 10 },
  heading: { fontSize: 18, fontWeight: '600' },
  text: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
  command: { alignSelf: 'flex-start', fontFamily: 'monospace', fontSize: 18, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, minHeight: 72 },
  dot: { width: 11, height: 11, borderRadius: 6 },
  remove: { justifyContent: 'center', paddingHorizontal: 16 },
  pressed: { opacity: 0.6 },
  actions: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 16, borderTopWidth: 1 },
});
