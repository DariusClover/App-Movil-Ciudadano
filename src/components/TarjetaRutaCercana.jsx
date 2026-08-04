import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  calcularEtaDesdeDistancia,
  formatearDistancia,
} from "../utils/formatters";

/**
 * Tarjeta flotante inferior (Bottom Card). Muestra la ruta más cercana o el
 * camión seleccionado: título (ruta + placa), distancia a la ubicación y ETA
 * dinámico, con botón secundario para centrar la cámara en el camión.
 *
 * @param {{
 *   camion?: {
 *     nombreRuta: string,
 *     placa: string,
 *     distanciaKm: number|null,
 *     velocidadMs: number|null,
 *     latitud: number|null,
 *     longitud: number|null,
 *   }|null,
 *   cargando?: boolean,
 *   error?: string|null,
 *   permisoDenegado?: boolean,
 *   onSolicitarUbicacion?: () => void,
 *   onCentrar?: (lat: number, lon: number) => void,
 *   onCerrar?: () => void,
 *   onVerDetalle?: () => void,
 * }} props
 */
export default function TarjetaRutaCercana({
  camion = null,
  cargando = false,
  error = null,
  permisoDenegado = false,
  onSolicitarUbicacion,
  onCentrar,
  onCerrar,
  onVerDetalle,
}) {
  const eta =
    camion?.distanciaKm != null
      ? calcularEtaDesdeDistancia(camion.distanciaKm, camion.velocidadMs)
      : null;

  const textoDistancia =
    camion?.distanciaKm != null
      ? `A ${formatearDistancia(camion.distanciaKm)} de tu ubicación`
      : null;

  let textoEta = null;
  if (eta) {
    if (eta.estado === "ok") {
      // El formateador devuelve "~8 min"; el copy de la app es "Llegada aprox. en 8 min".
      const limpio = eta.texto.replace("~", "").trim();
      textoEta = `Llegada aprox. en ${limpio}`;
    } else if (eta.estado === "detenido") {
      textoEta = "Detenido en recolección";
    } else if (eta.estado === "sin_velocidad") {
      textoEta = "Esperando señal GPS del camión";
    } else {
      textoEta = "Distancia no disponible";
    }
  }

  const puedeCentrar =
    camion != null && camion.latitud != null && camion.longitud != null;

  return (
    <View style={styles.card}>
      {camion ? (
        <>
          <View style={styles.header}>
            <View style={styles.titulos}>
              <Text style={styles.ruta} numberOfLines={1}>
                {camion.nombreRuta}
              </Text>
              <View style={styles.placaChip}>
                <Text style={styles.placa}>{camion.placa}</Text>
              </View>
            </View>
            {onCerrar ? (
              <TouchableOpacity
                onPress={onCerrar}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Cerrar tarjeta"
              >
                <Text style={styles.cerrar}>Cerrar</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {textoDistancia ? (
            <Text style={styles.distancia}>{textoDistancia}</Text>
          ) : null}
          {textoEta ? (
            <Text
              style={[
                styles.eta,
                eta?.estado === "detenido" ? styles.etaDetenido : null,
              ]}
            >
              {textoEta}
            </Text>
          ) : null}

          <View style={styles.acciones}>
            {onCentrar && puedeCentrar ? (
              <TouchableOpacity
                style={[styles.boton, styles.botonSecundario]}
                onPress={() => onCentrar(camion.latitud, camion.longitud)}
                accessibilityRole="button"
                accessibilityLabel="Centrar el mapa en el camión"
              >
                <Text style={[styles.botonTexto, styles.botonTextoSecundario]}>
                  Centrar en el mapa
                </Text>
              </TouchableOpacity>
            ) : null}
            {onVerDetalle ? (
              <TouchableOpacity
                style={[styles.boton, styles.botonPrimario]}
                onPress={onVerDetalle}
                accessibilityRole="button"
                accessibilityLabel="Ver detalle de la ruta"
              >
                <Text style={[styles.botonTexto, styles.botonTextoPrimario]}>
                  Ver detalle
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </>
      ) : (
        <View style={styles.vacio}>
          <TouchableOpacity
            style={styles.botonCta}
            onPress={onSolicitarUbicacion}
            disabled={cargando}
            accessibilityRole="button"
            accessibilityLabel="Buscar la ruta más cercana"
          >
            {cargando ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.botonTextoCta}>Ruta más cercana</Text>
            )}
          </TouchableOpacity>

          {permisoDenegado ? (
            <Text style={styles.hint}>
              Sin permiso de ubicación: el mapa sigue disponible.
            </Text>
          ) : null}
          {error && !permisoDenegado ? (
            <Text style={styles.error}>{error}</Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderCurve: "continuous",
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 6,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  titulos: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ruta: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: "700",
    color: "#1A202C",
  },
  placaChip: {
    backgroundColor: "#EBF4FF",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: "#D6E4F5",
  },
  placa: { fontSize: 13, fontWeight: "700", color: "#1A365D" },
  cerrar: { color: "#718096", fontSize: 13 },
  distancia: { fontSize: 14, color: "#2D3748" },
  eta: { fontSize: 14, fontWeight: "600", color: "#00A86B" },
  etaDetenido: { color: "#ED8936" },
  acciones: { flexDirection: "row", gap: 10, marginTop: 4 },
  boton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  botonPrimario: { backgroundColor: "#00A86B" },
  botonTextoPrimario: { color: "#fff", fontWeight: "700" },
  botonSecundario: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#CBD5E0",
  },
  botonTextoSecundario: { color: "#1A365D", fontWeight: "700" },
  botonTexto: { fontSize: 14 },
  vacio: { gap: 8 },
  botonCta: {
    backgroundColor: "#1A365D",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  botonTextoCta: { color: "#fff", fontWeight: "700" },
  hint: { fontSize: 12, color: "#718096" },
  error: { fontSize: 12, color: "#E53E3E" },
});
