import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { readAddress } from './address';
import { Button } from './Button';
import { useTheme } from './theme';

export function AddressSheet({ onFound, onClose }: { onFound: (url: string) => void; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);

  const open = () => {
    const url = readAddress(text);
    if (url) onFound(url);
    else setWrong(true);
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={[styles.fill, styles.scrim]}>
        <Pressable style={styles.fill} accessibilityLabel="Close" onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: theme.card, paddingBottom: insets.bottom + 20 }]}>
          <Text style={[styles.title, { color: theme.ink }]} accessibilityRole="header">
            Address of the project
          </Text>
          <Text style={[styles.help, { color: wrong ? theme.problem : theme.soft }]} accessibilityLiveRegion="polite">
            {wrong ? 'That does not look like an address. It should look like 192.168.1.20:8081' : 'The laptop shows it next to "Phone".'}
          </Text>
          <TextInput
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            inputMode="url"
            accessibilityLabel="Address of the project"
            placeholder="192.168.1.20:8081"
            placeholderTextColor={theme.soft}
            returnKeyType="go"
            submitBehavior="submit"
            value={text}
            onChangeText={(value) => {
              setText(value);
              setWrong(false);
            }}
            onSubmitEditing={open}
            style={[styles.input, { color: theme.ink, borderColor: wrong ? theme.problem : theme.line, backgroundColor: theme.background }]}
          />
          <View style={styles.row}>
            <Button quiet label="Cancel" onPress={onClose} />
            <Button label="Open" onPress={open} />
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
  input: { minHeight: 52, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, fontSize: 18 },
  row: { flexDirection: 'row', gap: 12, marginTop: 4 },
});
