import { Text, View } from "react-native";

import type { BadgeTone } from "@/lib/ticket-labels";

/**
 * Pastilla de color para un valor de estado (estado o prioridad de un ticket).
 * `sm` es la de las filas de las listas, donde la normal ocupa demasiado.
 */
export function Badge({
  tone,
  label,
  size = "md",
}: {
  tone: BadgeTone;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <View
      className={`rounded-full ${size === "sm" ? "px-2 py-0.5" : "px-3 py-1"} ${tone.container}`}
    >
      <Text className={`text-xs font-semibold ${tone.text}`}>{label}</Text>
    </View>
  );
}