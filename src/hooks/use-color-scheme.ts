import { useThemeStore } from '@/store/theme-store';

/** El tema vigente: el que eligio el usuario o, si no eligio, el del sistema. */
export function useColorScheme() {
  return useThemeStore((state) => state.scheme);
}