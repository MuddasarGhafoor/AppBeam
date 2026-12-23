import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import { useTheme } from './theme';

const LIGHT = '#FFF3CF';
/** The moment in the animation where everything is lit. */
const LIT = 0.75;

/** The AppBeam mark: a light that reaches a phone and turns its screen on. It repeats while searching. */
export function BeamMark({ size, searching }: { size: number; searching: boolean }) {
  const theme = useTheme();
  const time = useRef(new Animated.Value(LIT)).current;
  const [still, setStill] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const change = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => change.remove();
  }, []);

  useEffect(() => {
    if (!searching || still) {
      time.setValue(LIT);
      return;
    }
    time.setValue(0);
    const repeat = Animated.loop(
      Animated.timing(time, { toValue: 1, duration: 2200, easing: Easing.linear, useNativeDriver: true })
    );
    repeat.start();
    return () => repeat.stop();
  }, [time, searching, still]);

  const at = (part: number) => size * part;
  const step = (inputRange: number[], outputRange: number[]) =>
    time.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: at(0.25), backgroundColor: theme.sun, overflow: 'hidden' }}>
      <Animated.View
        style={{
          position: 'absolute',
          left: at(0.166),
          top: at(0.23),
          // A triangle pointing left, made of borders.
          borderRightWidth: at(0.381),
          borderTopWidth: at(0.27),
          borderBottomWidth: at(0.27),
          borderRightColor: LIGHT,
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
          transformOrigin: 'left',
          opacity: step([0.85, 1], [1, 0]),
          transform: [{ scale: step([0, 0.4], [0, 1]) }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: at(0.14),
          top: at(0.455),
          width: at(0.09),
          height: at(0.09),
          borderRadius: at(0.045),
          backgroundColor: theme.onSun,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: at(0.508),
          top: at(0.186),
          width: at(0.363),
          height: at(0.628),
          borderRadius: at(0.086),
          padding: at(0.051),
          backgroundColor: theme.onSun,
        }}>
        <Animated.View
          style={{
            flex: 1,
            borderRadius: at(0.043),
            backgroundColor: LIGHT,
            opacity: step([0.35, 0.55, 0.85, 1], [0, 1, 1, 0]),
          }}
        />
      </View>
    </View>
  );
}
