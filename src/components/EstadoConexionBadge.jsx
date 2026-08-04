import React from "react";
import { StyleSheet, Text, View } from "react-native";

const COLOR_EN_VIVO = "#00A86B";
const COLOR_RECONECTANDO = "#ED8936";

/**
 * Chip de salud del canal Realtime. Flota sobre el mapa y comunica de forma
 * sobria si la transmisión está activa o en reconexión.
 * @param {{ estaActualizado?: boolean }} props
 */
export default function EstadoConexionBadge({ estaActualizado = true }) {
  const enVivo = estaActualizado;
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: enVivo
            ? "rgba(255,255,255,0.92)"
            : "rgba(255,250,235,0.95)",
        },
      ]}
      accessibilityRole="text"
      accessibilityLabel={
        enVivo ? "Transmisión en vivo" : "Reconectando"
      }
    >
      <View
        style={[
          styles.punto,
          { backgroundColor: enVivo ? COLOR_EN_VIVO : COLOR_RECONECTANDO },
        ]}
      />
      <Text style={styles.label}>
        {enVivo ? "Transmisión en vivo" : "Reconectando..."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  punto: { width: 8, height: 8, borderRadius: 4 },
  label: { fontSize: 12, fontWeight: "600", color: "#1A202C" },
});
