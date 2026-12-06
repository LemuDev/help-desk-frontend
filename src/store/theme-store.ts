import * as SecureStore from 'expo-secure-store';
import { colorScheme } from 'nativewind';
import { Appearance, Platform } from 'react-native';
import { create } from 'zustand';

type Scheme = 'light' | 'dark';

const THEME_KEY = 'helpdesk.theme';

function isScheme(value: string | null): value is Scheme {
  return value === 'light' || value === 'dark';
}

function systemScheme(): Scheme {
  return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
}

// Igual que `token-storage.ts`: en web no hay SecureStore, y el acceso puede
// lanzar (prerender, incognito). Sin almacenamiento el tema dura la sesion.
async function readStoredScheme(): Promise<Scheme | null> {
  try {
    const value =
      Platform.OS === 'web'
        ? localStorage.getItem(THEME_KEY)
        : await SecureStore.getItemAsync(THEME_KEY);
    return isScheme(value) ? value : null;
  } catch {
    return null;
  }
}

async function storeScheme(scheme: Scheme): Promise<void> {
  try {
    if (Platform.OS === 'web') localStorage.setItem(THEME_KEY, scheme);
    else await SecureStore.setItemAsync(THEME_KEY, scheme);
  } catch {
    // No es fatal.
  }
}

/**
 * Le dice a NativeWind que tema pintar. Siguiendo al sistema, en nativo no hay
 * que hacer nada: fijarlo sobrescribiria `Appearance` y dejaria de seguirlo. En
 * web si, porque con `darkMode: 'class'` el tema es la clase `dark` del `<html>`.
 */
function applyScheme(scheme: Scheme, isManual: boolean) {
  if (Platform.OS === 'web' || isManual) colorScheme.set(scheme);
}

type ThemeState = {
  scheme: Scheme;
  /** Lo eligio el usuario. Si no, sigue al sistema. */
  isManual: boolean;
  /** Lee la eleccion guardada. Llamar una vez al arrancar. */
  hydrate: () => Promise<void>;
  toggle: () => void;
};

let isListening = false;

export const useThemeStore = create<ThemeState>((set, get) => ({
  // En web arranca igual que el HTML prerenderizado; `hydrate` lo corrige.
  scheme: Platform.OS === 'web' ? 'light' : systemScheme(),
  isManual: false,

  hydrate: async () => {
    const stored = await readStoredScheme();
    const scheme = stored ?? systemScheme();
    set({ scheme, isManual: stored !== null });
    applyScheme(scheme, stored !== null);

    if (isListening) return;
    isListening = true;
    Appearance.addChangeListener(() => {
      if (get().isManual) return;
      const next = systemScheme();
      set({ scheme: next });
      applyScheme(next, false);
    });
  },

  toggle: () => {
    const scheme = get().scheme === 'dark' ? 'light' : 'dark';
    set({ scheme, isManual: true });
    applyScheme(scheme, true);
    void storeScheme(scheme);
  },
}));