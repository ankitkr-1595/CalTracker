import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0B0B0F',
    textSecondary: '#6B6F7A',
    background: '#F5F5F7',
    card: '#FFFFFF',
    cardMuted: '#EEEEF1',
    border: '#E3E3E8',
    primary: '#0B0B0F',
    onPrimary: '#FFFFFF',
    calories: '#FF6B2C',
    protein: '#EF4867',
    carbs: '#F2A93B',
    fat: '#3D8BF2',
    fiber: '#2BA88A',
    success: '#1FB869',
    danger: '#E5484D',
    track: '#ECECF0',
  },
  dark: {
    text: '#F5F5F7',
    textSecondary: '#9CA0AB',
    background: '#000000',
    card: '#151518',
    cardMuted: '#1F1F23',
    border: '#2A2A30',
    primary: '#F5F5F7',
    onPrimary: '#0B0B0F',
    calories: '#FF7A40',
    protein: '#FF5C7A',
    carbs: '#FFBA4F',
    fat: '#5C9EFF',
    fiber: '#3CC9A3',
    success: '#2BD07B',
    danger: '#FF6369',
    track: '#26262B',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };
export type ThemeColor = keyof Palette;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', rounded: 'ui-rounded', mono: 'ui-monospace' },
  web: { sans: 'var(--font-display)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
  default: { sans: 'normal', rounded: 'normal', mono: 'monospace' },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

export const MaxContentWidth = 640;
