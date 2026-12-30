import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './Button';
import type { LockedError } from './projects';
import { useTheme } from './theme';

const help = {
  locked: 'The laptop shows it next to the code.',
  wrong: 'That is not the PIN. Look at the laptop again.',
  wait: 'Too many tries. Wait a minute, then try again.',
};

export function PinSheet({
  why,
  busy,
  onPin,
  onClose,
}: {
  why: LockedError['why'];
  busy: boolean;
  onPin: (pin: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const bad = why !== 'locked' && !pin;

  // A refused PIN is cleared, ready for the next try.
  useEffect(() => {
    if (!busy) setPin('');
  }, [busy]);

  const type = (text: string) => {
    // Not switched off meanwhile, because that would close the keyboard.
    if (busy) return;
    const digits = text.replace(/\D/g, '').slice(0, 4);
    setPin(digits);
    if (digits.length === 4) onPin(digits);
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={[styles.fill, styles.scrim]}>
        <Pressable style={styles.fill} accessibilityLabel="Close" onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: theme.card, paddingBottom: insets.bottom + 20 }]}>
          <Text style={[styles.title, { color: theme.ink }]} accessibilityRole="header">
            PIN of the project
          </Text>
          <Text style={[styles.help, { color: bad ? theme.problem : theme.soft }]} accessibilityLiveRegion="polite">
            {pin ? help.locked : help[why]}
          </Text>
          <TextInput
            autoFocus
            inputMode="numeric"
            maxLength={4}
            accessibilityLabel="PIN of the project"
            placeholder="––––"
            placeholderTextColor={theme.line}
            value={pin}
            onChangeText={type}
            style={[styles.input, { color: theme.ink, borderColor: bad ? theme.problem : theme.line, backgroundColor: theme.background }]}
          />
          <View style={styles.row}>
            <Button quiet label="Cancel" onPress={onClose} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrim: { backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12, elevation: 24 },
  title: { fontSize: 20, fontWeight: '700' },
  help: { fontSize: 15, lineHeight: 21 },
  input: { minHeight: 64, borderWidth: 1, borderRadius: 12, fontSize: 30, fontWeight: '700', letterSpacing: 14, textAlign: 'center' },
  row: { flexDirection: 'row', marginTop: 4 },
});
