import { useEffect, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';
import { supportedCpuArchitectures } from 'expo-device';
import app from '../app.json';
import { Button } from './Button';
import { findNewVersion, type NewVersion } from './release';
import { useTheme } from './theme';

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
        if (response.ok) setFound(findNewVersion(await response.json(), app.expo.version, supportedCpuArchitectures ?? []));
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

/** Shows up only when a newer AppBeam is on GitHub. */
export function NewVersionCard() {
  const theme = useTheme();
  const found = useNewVersion();
  const [failed, setFailed] = useState(false);
  if (!found) return null;

  const download = () => {
    setFailed(false);
    Linking.openURL(found.url).catch(() => setFailed(true));
  };
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]} accessibilityLiveRegion="polite">
      <Text style={[styles.heading, { color: theme.ink }]}>AppBeam {found.version} is ready</Text>
      <Text style={[styles.text, { color: theme.soft }]}>
        {failed
          ? 'The browser could not be opened. Get it from the Releases page on GitHub.'
          : `Download it (${found.megabytes} MB), then open the file to install it over this one. Your list stays.`}
      </Text>
      <View style={styles.actions}>
        <Button label="Download" onPress={download} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 10 },
  heading: { fontSize: 18, fontWeight: '600' },
  text: { fontSize: 16, lineHeight: 23 },
  actions: { flexDirection: 'row', marginTop: 6 },
});
