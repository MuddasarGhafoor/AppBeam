import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from './theme';

export function Button({
  label,
  onPress,
  quiet = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  quiet?: boolean;
  busy?: boolean;
}) {
  const theme = useTheme();
  const color = quiet ? theme.ink : theme.onSun;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        quiet ? { backgroundColor: theme.card, borderColor: theme.line } : { backgroundColor: theme.sun, borderColor: theme.sun },
        pressed && styles.pressed,
      ]}>
      {busy ? <ActivityIndicator color={color} /> : <Text style={[styles.label, { color }]}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flex: 1, minHeight: 52, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  label: { fontSize: 16, fontWeight: '600' },
  pressed: { opacity: 0.75 },
});
