import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useRecorridosActivos } from "../hooks/useRecorridosActivos";
import { useRutaCercana } from "../hooks/useRutaCercana";
import { useUbicacionContext } from "../context/UbicacionContext";
import MapaRecorridos from "../components/MapaRecorridos";
import EstadoConexionBadge from "../components/EstadoConexionBadge";
import TarjetaRutaCercana from "../components/TarjetaRutaCercana";

function PantallaCarga() {
  return (
    <View style={styles.centered}>
      <ActivityIndicator size="large" color="#00A86B" />
      <Text style={styles.muted}>Cargando recorridos activos…</Text>
    </View>
  );
}

function PantallaError({ mensaje, onReintentar }) {
  return (
    <View style={styles.centered}>
      <Text style={styles.errorTitle}>Sin conexión o error de datos</Text>
      <Text style={styles.muted}>{mensaje}</Text>
      <TouchableOpacity style={styles.retry} onPress={onReintentar}>
        <Text style={styles.retryText}>Reintentar</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function MapaPublicoScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const mapaRef = useRef(null);
  const { marcadores = [], cargando, error, estaActualizado, reintentar } =
    useRecorridosActivos();
  const {
    coordenadas,
    obtenerUbicacion,
    cargando: cargandoUbicacion,
    permisoDenegado,
    error: errorUbicacion,
  } = useUbicacionContext();
  const {
    rutasCercanas,
    rutaMasCercana,
    cargando: cargandoCercana,
    error: errorCercana,
    buscarRutaCercana,
  } = useRutaCercana();

  /** Solo el id: las métricas se leen siempre del marcador live en `marcadores`. */
  const [seleccionadoId, setSeleccionadoId] = useState(null);
  const [centrandoEnMi, setCentrandoEnMi] = useState(false);

  const seleccionadoLive = useMemo(() => {
    if (!seleccionadoId) return null;
    return marcadores.find((m) => m.recorridoId === seleccionadoId) ?? null;
  }, [marcadores, seleccionadoId]);

  /** Distancia PostGIS del camión seleccionado (RPC), no solo del “más cercano”. */
  const distanciaSeleccionada = useMemo(() => {
    if (!seleccionadoId || !rutasCercanas?.length) return null;
    const match = rutasCercanas.find((r) => r.recorrido_id === seleccionadoId);
    if (match?.distancia_km == null) return null;
    const km = Number(match.distancia_km);
    return Number.isFinite(km) ? km : null;
  }, [seleccionadoId, rutasCercanas]);

  const velocidadCercana = useMemo(() => {
    if (!rutaMasCercana?.recorrido_id) return null;
    const match = marcadores.find(
      (m) => m.recorridoId === rutaMasCercana.recorrido_id,
    );
    return match?.velocidadMs ?? null;
  }, [rutaMasCercana, marcadores]);

  /**
   * Fuente de datos de la tarjeta flotante: prioriza el camión seleccionado
   * (con métricas live) y cae a la ruta más cercana de la RPC.
   */
  const camionTarjeta = useMemo(() => {
    if (seleccionadoLive) {
      return {
        nombreRuta: seleccionadoLive.ruta?.nombre_ruta || "Ruta sin nombre",
        placa: seleccionadoLive.vehiculo?.placa || "Sin placa",
        distanciaKm: distanciaSeleccionada,
        velocidadMs: seleccionadoLive.velocidadMs ?? null,
        latitud: seleccionadoLive.latitud,
        longitud: seleccionadoLive.longitud,
      };
    }
    if (rutaMasCercana) {
      return {
        nombreRuta: rutaMasCercana.nombre_ruta || "Ruta cercana",
        placa: rutaMasCercana.placa_vehiculo || "Camión",
        distanciaKm: rutaMasCercana.distancia_km ?? null,
        velocidadMs: velocidadCercana,
        latitud: null,
        longitud: null,
      };
    }
    return null;
  }, [
    seleccionadoLive,
    rutaMasCercana,
    distanciaSeleccionada,
    velocidadCercana,
  ]);

  const onSeleccionarMarcador = async (marcador) => {
    if (!marcador?.recorridoId) return;
    setSeleccionadoId(marcador.recorridoId);

    // Si ya hay coords (FAB o ruta cercana previa), refrescar distancias RPC
    // para poder mostrar ETA del camión seleccionado.
    const punto = coordenadas;
    if (!punto) return;
    try {
      await buscarRutaCercana(punto.latitud, punto.longitud);
    } catch {
      // error ya expuesto por el hook
    }
  };

  const onSolicitarRutaCercana = async () => {
    const punto = coordenadas || (await obtenerUbicacion({ forzar: true }));
    if (!punto) return;
    try {
      const lista = await buscarRutaCercana(punto.latitud, punto.longitud);
      if (lista?.[0]?.recorrido_id) {
        setSeleccionadoId(lista[0].recorrido_id);
      }
    } catch {
      // error ya expuesto por el hook
    }
  };

  /** Relé GPS puntual y recentra el mapa (sin tracking continuo). */
  const onRetomarMiUbicacion = async () => {
    setCentrandoEnMi(true);
    try {
      const punto = await obtenerUbicacion({ forzar: true });
      if (punto) {
        mapaRef.current?.centrarEnUsuario(punto);
      }
    } finally {
      setCentrandoEnMi(false);
    }
  };

  if (cargando && marcadores.length === 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <PantallaCarga />
      </SafeAreaView>
    );
  }

  if (error && marcadores.length === 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <PantallaError mensaje={error} onReintentar={reintentar} />
      </SafeAreaView>
    );
  }

  const textoSubtitulo =
    marcadores.length === 0
      ? "No hay recorridos activos ahora."
      : `${marcadores.length} camión(es) activo(s)${
          !estaActualizado ? " · reconectando" : ""
        }`;

  return (
    <View style={styles.screen}>
      {/* Mapa de fondo a pantalla completa */}
      <View style={StyleSheet.absoluteFillObject}>
        <MapaRecorridos
          ref={mapaRef}
          marcadores={marcadores}
          seleccionadoId={seleccionadoId}
          onSeleccionar={onSeleccionarMarcador}
          ubicacionCiudadano={coordenadas}
        />
      </View>

      {/* Overlay superior: título + indicador de salud Realtime */}
      <View
        pointerEvents="box-none"
        style={[styles.overlaySuperior, { paddingTop: insets.top + 8 }]}
      >
        <View style={styles.filaSuperior}>
          <View style={styles.bloqueTitulo}>
            <Text style={styles.title}>Recolección en vivo</Text>
            <Text style={styles.subtitle}>{textoSubtitulo}</Text>
          </View>
          <EstadoConexionBadge estaActualizado={estaActualizado} />
        </View>
      </View>

      {/* Tarjeta flotante inferior + FAB, apilados desde el borde inferior */}
      <View style={styles.apiladoInferior}>
        <View
          pointerEvents="box-none"
          style={[styles.wrapTarjeta, { paddingBottom: insets.bottom + 10 }]}
        >
          <TarjetaRutaCercana
            camion={camionTarjeta}
            cargando={cargandoCercana || cargandoUbicacion}
            error={errorCercana || errorUbicacion}
            permisoDenegado={permisoDenegado}
            onSolicitarUbicacion={onSolicitarRutaCercana}
            onCentrar={(lat, lon) => mapaRef.current?.centrarEnCamion(lat, lon)}
            onCerrar={seleccionadoLive ? () => setSeleccionadoId(null) : undefined}
            onVerDetalle={
              seleccionadoLive
                ? () =>
                    navigation.navigate("DetalleRuta", {
                      marcador: seleccionadoLive,
                      distanciaKm: distanciaSeleccionada,
                    })
                : undefined
            }
          />
        </View>

        <TouchableOpacity
          style={styles.fabUbicacion}
          onPress={onRetomarMiUbicacion}
          disabled={centrandoEnMi || cargandoUbicacion}
          accessibilityRole="button"
          accessibilityLabel="Centrar en mi ubicación"
        >
          {centrandoEnMi || cargandoUbicacion ? (
            <ActivityIndicator color="#1A365D" />
          ) : (
            <Text style={styles.fabTexto}>◎</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F7FAFC" },
  screen: {
    flex: 1,
    backgroundColor: "#F7FAFC",
    justifyContent: "flex-end",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 10,
  },
  overlaySuperior: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
  },
  filaSuperior: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  bloqueTitulo: {
    flexShrink: 1,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 12,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 12,
    paddingVertical: 8,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  title: { fontSize: 18, fontWeight: "700", color: "#1A202C" },
  subtitle: { marginTop: 2, fontSize: 12, color: "#4A5568" },
  apiladoInferior: {
    paddingHorizontal: 16,
    gap: 10,
  },
  wrapTarjeta: {
    width: "100%",
  },
  fabUbicacion: {
    alignSelf: "flex-end",
    marginBottom: 12,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  fabTexto: { fontSize: 22, color: "#1A365D", fontWeight: "700" },
  muted: { color: "#718096", textAlign: "center" },
  errorTitle: { fontSize: 18, fontWeight: "700", color: "#1A202C" },
  retry: {
    marginTop: 8,
    backgroundColor: "#00A86B",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: { color: "#fff", fontWeight: "700" },
});
