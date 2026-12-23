import { useColorScheme } from 'react-native';

const shared = { sun: '#FFC62B', onSun: '#17191C' };

const light = {
  ...shared,
  background: '#F3F4F6',
  card: '#FFFFFF',
  line: '#DFE2E7',
  ink: '#17191C',
  soft: '#5B626D',
  good: '#1A7F45',
  problem: '#B3261E',
};

const dark: typeof light = {
  ...shared,
  background: '#121417',
  card: '#1B1E23',
  line: '#2C3037',
  ink: '#F1F2F4',
  soft: '#9AA2AE',
  good: '#4FCE85',
  problem: '#FF8A80',
};

export type Theme = typeof light;

export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);
