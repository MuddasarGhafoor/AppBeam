import { useEffect, useRef, useState } from 'react';
import { Linking, Modal, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { readAddress, readPin } from './address';
import { Button } from './Button';
import { useTheme } from './theme';

export function Scanner({ onFound, onClose }: { onFound: (url: string, pin?: string) => void; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, askPermission] = useCameraPermissions();
  const [wrongCode, setWrongCode] = useState(false);
  const found = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) askPermission();
  }, [permission, askPermission]);

  const onScan = (text: string) => {
    if (found.current) return;
    const url = readAddress(text);
    if (!url) return setWrongCode(true);
    // The camera reports the same code many times a second.
    found.current = true;
    onFound(url, readPin(text) ?? undefined);
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.fill, { backgroundColor: '#000' }]}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => onScan(data)}
          />
        ) : null}
        <View style={styles.middle}>
          {permission?.granted ? (
            <View style={[styles.frame, { borderColor: theme.sun }]} />
          ) : permission && !permission.canAskAgain ? (
            <Text style={styles.text}>AppBeam needs the camera to scan the code. You can allow it in Settings.</Text>
          ) : null}
        </View>
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 20 }]}>
          <Text style={styles.text} accessibilityLiveRegion="polite">
            {wrongCode ? 'That is not an AppBeam code. Scan the one on your laptop.' : 'Scan the code on your laptop'}
          </Text>
          <View style={styles.row}>
            <Button quiet label="Close" onPress={onClose} />
            {permission && !permission.granted && !permission.canAskAgain ? (
              <Button label="Open Settings" onPress={() => Linking.openSettings()} />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  frame: { width: 240, height: 240, borderWidth: 4, borderRadius: 28 },
  bottom: { backgroundColor: 'rgba(0,0,0,0.65)', padding: 20, gap: 16 },
  row: { flexDirection: 'row', gap: 12 },
  text: { color: '#fff', fontSize: 16, lineHeight: 23, textAlign: 'center' },
});
