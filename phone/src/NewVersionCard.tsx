import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';
import { supportedCpuArchitectures } from 'expo-device';
import app from '../app.json';
import { Button } from './Button';
import { findNewVersion, type NewVersion } from './release';
import { useTheme } from './theme';
import { clearDownloads, download, install, isDownloaded } from './update';

const LATEST = 'https://api.github.com/repos/MuddasarGhafoor/AppBeam/releases/latest';
// GitHub answers 60 questions an hour for everyone on the same Wi-Fi together.
const PAUSE = 10 * 60 * 1000;

function useNewVersion(): NewVersion | null {
  const [found, setFound] = useState<NewVersion | null>(null);

  useEffect(() => {
    let last = 0;
    const check = async () => {
      if (Date.now() - last < PAUSE) return;
      last = Date.now();
      try {
        const response = await fetch(LATEST);
        if (!response.ok) return;
        const version = findNewVersion(await response.json(), app.expo.version, supportedCpuArchitectures ?? []);
        // Nothing newer means the last download is installed by now.
        if (!version) clearDownloads();
        // The same version again keeps its object, so a running download is not disturbed.
        setFound((before) => (before?.version === version?.version ? before : version));
      } catch {
        // No internet. Ask again the next time the app comes to the front.
        last = 0;
      }
    };
    check();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => listener.remove();
  }, []);

  return found;
}

/** Shows up only when a newer AppBeam is on GitHub. Downloads it here and opens Android's installer. */
export function NewVersionCard() {
  const theme = useTheme();
  const found = useNewVersion();
  const [step, setStep] = useState<'offer' | 'downloading' | 'downloaded' | 'failed'>('offer');
  const [done, setDone] = useState(0);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  // Android closes the app when the person allows it to install apps. The file is still here then.
  useEffect(() => {
    if (found && isDownloaded(found)) setStep('downloaded');
  }, [found]);
  if (!found) return null;

  const openInstaller = () => install(found).catch(() => setStep('failed'));
  const update = async () => {
    const mine = new AbortController();
    abort.current = mine;
    setDone(0);
    setStep('downloading');
    try {
      await download(found, setDone, mine.signal);
      setStep('downloaded');
      // Android does not let an app in the background open the installer. The button does it then.
      if (AppState.currentState === 'active') await openInstaller();
    } catch {
      setStep(mine.signal.aborted ? 'offer' : 'failed');
    }
  };

  const size = Math.round(found.bytes / 1e6);
  const text = {
    offer: `${size} MB. Your list of projects stays.`,
    downloading: `${Math.round(done * size)} of ${size} MB`,
    downloaded: 'Downloaded. Android asks you once more before it installs.',
    failed: 'That did not work. Check the internet and try again, or get it in the browser.',
  }[step];
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
      <Text style={[styles.heading, { color: theme.ink }]}>AppBeam {found.version} is ready</Text>
      {step === 'offer' && found.news.length ? (
        <View>
          {found.news.map((line) => (
            <Text key={line} style={[styles.text, { color: theme.ink }]}>
              {'\u2022'} {line}
            </Text>
          ))}
        </View>
      ) : null}
      <Text style={[styles.text, { color: theme.soft }]} accessibilityLiveRegion={step === 'downloading' ? 'none' : 'polite'}>
        {text}
      </Text>
      {step === 'downloading' ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Download"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(done * 100) }}
          style={[styles.track, { backgroundColor: theme.line }]}>
          <View style={[styles.bar, { backgroundColor: theme.sun, width: `${done * 100}%` }]} />
        </View>
      ) : null}
      <View style={styles.actions}>
        {step === 'offer' ? <Button label="Update" onPress={update} /> : null}
        {step === 'downloading' ? <Button quiet label="Cancel" onPress={() => abort.current?.abort()} /> : null}
        {step === 'downloaded' ? <Button label="Install" onPress={openInstaller} /> : null}
        {step === 'failed' ? (
          <>
            <Button quiet label="Browser" onPress={() => void Linking.openURL(found.url).catch(() => {})} />
            <Button label="Try again" onPress={update} />
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 10 },
  heading: { fontSize: 18, fontWeight: '600' },
  text: { fontSize: 16, lineHeight: 23 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 6 },
});
