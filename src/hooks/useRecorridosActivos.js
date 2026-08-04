import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../api/supabaseClient";

const CANAL_LIVE = "posiciones-live-ciudadano";

/**
 * Formatea cualquier error a un string seguro sin asumir que sea un Error.
 * @param {unknown} err
 */
function formatearError(err) {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Carga recorridos en_curso + posiciones_live y mantiene un canal Realtime.
 * El estado de marcadores vive aquí, no en el componente de mapa.
 */
export function useRecorridosActivos() {
  const [marcadores, setMarcadores] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [estaActualizado, setEstaActualizado] = useState(true);

  /**
   * Promesa de fetch en vuelo (dedupe): evita consultas concurrentes y
   * asegura que los datos aplicados siempre correspondan a la petición vigente.
   */
  const enVueloRef = useRef(null);

  /**
   * Fetch + merge de recorridos y posiciones_live. Sin efectos de estado.
   * Devuelve el array de marcadores o lanza un Error.
   */
  const obtenerDatos = useCallback(async () => {
    const { data: recorridos, error: errorRecorridos } = await supabase
      .from("recorridos")
      .select(
        `
        id,
        estado,
        ruta_id,
        vehiculo_id,
        fecha_inicio,
        Rutas ( id, nombre_ruta, shape, id_ruta ),
        vehiculos ( id, placa, marca, modelo ),
        Chofer:chofer_id ( nombre, apellido )
      `,
      )
      .eq("estado", "en_curso");

    if (errorRecorridos) {
      throw new Error(`[useRecorridosActivos] ${errorRecorridos.message}`);
    }

    const { data: lives, error: errorLive } = await supabase
      .from("posiciones_live")
      .select(
        "recorrido_id, latitud, longitud, velocidad_ms, timestamp_captura, updated_at",
      );

    if (errorLive) {
      throw new Error(`[useRecorridosActivos] ${errorLive.message}`);
    }

    const livePorRecorrido = new Map(
      (lives || []).map((p) => [p.recorrido_id, p]),
    );

    return (recorridos || []).map((rec) => {
      const live = livePorRecorrido.get(rec.id) || null;
      return {
        recorridoId: rec.id,
        estado: rec.estado,
        fechaInicio: rec.fecha_inicio,
        ruta: rec.Rutas || null,
        vehiculo: rec.vehiculos || null,
        chofer: rec.Chofer || null,
        latitud: live?.latitud ?? null,
        longitud: live?.longitud ?? null,
        velocidadMs: live?.velocidad_ms ?? null,
        timestampCaptura: live?.timestamp_captura ?? null,
        updatedAt: live?.updated_at ?? null,
      };
    });
  }, []);

  /**
   * Dedupe de peticiones: reutiliza la petición en vuelo si existe, o inicia una nueva.
   * Previene la carrera entre la carga inicial y los refrescos Realtime.
   */
  const ejecutarFetch = useCallback(() => {
    if (enVueloRef.current) return enVueloRef.current;
    const promesa = obtenerDatos().finally(() => {
      enVueloRef.current = null;
    });
    enVueloRef.current = promesa;
    return promesa;
  }, [obtenerDatos]);

  /** Aplica datos frescos al estado de marcadores. */
  const aplicarDatos = useCallback((unidos) => {
    setMarcadores(unidos);
    setEstaActualizado(true);
  }, []);

  const cargarInicial = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const unidos = await ejecutarFetch();
      aplicarDatos(unidos);
      setCargando(false);
      return unidos;
    } catch (err) {
      const mensaje = formatearError(err);
      setCargando(false);
      setError(mensaje);
      throw new Error(mensaje);
    }
  }, [ejecutarFetch, aplicarDatos]);

  /**
   * Refresco en segundo plano: NO pone `cargando` en true ni reinicia `error`
   * a null (evita el parpadeo de carga ante eventos Realtime).
   */
  const refrescarSilencioso = useCallback(async () => {
    try {
      const unidos = await ejecutarFetch();
      aplicarDatos(unidos);
    } catch {
      setEstaActualizado(false);
    }
  }, [ejecutarFetch, aplicarDatos]);

  useEffect(() => {
    let activo = true;

    cargarInicial().catch((err) => {
      if (activo) {
        setError(formatearError(err));
        setCargando(false);
      }
    });

    const canal = supabase
      .channel(CANAL_LIVE)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "posiciones_live" },
        (payload) => {
          setEstaActualizado(true);
          if (payload.eventType === "DELETE") {
            const deletedId = payload.old?.recorrido_id;
            setMarcadores((prev) =>
              prev.filter((m) => m.recorridoId !== deletedId),
            );
            return;
          }

          const row = payload.new;
          if (!row) return;

          setMarcadores((prev) => {
            const idx = prev.findIndex((m) => m.recorridoId === row.recorrido_id);
            if (idx === -1) {
              // Nuevo camión: recargar metadata en segundo plano.
              refrescarSilencioso();
              return prev;
            }
            const actual = prev[idx];
            const velocidadNueva =
              row.velocidad_ms != null && Number.isFinite(Number(row.velocidad_ms))
                ? Number(row.velocidad_ms)
                : null;
            // Conservar última velocidad conocida si el GPS manda null temporalmente.
            const velocidadMs =
              velocidadNueva != null ? velocidadNueva : actual.velocidadMs ?? null;

            const copy = [...prev];
            copy[idx] = {
              ...actual,
              latitud: row.latitud ?? actual.latitud ?? null,
              longitud: row.longitud ?? actual.longitud ?? null,
              velocidadMs,
              timestampCaptura: row.timestamp_captura ?? actual.timestampCaptura ?? null,
              updatedAt: row.updated_at ?? actual.updatedAt ?? null,
            };
            return copy;
          });
        },
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setEstaActualizado(false);
        }
      });

    return () => {
      activo = false;
      supabase.removeChannel(canal);
    };
  }, [cargarInicial, refrescarSilencioso]);

  const reintentar = useCallback(async () => {
    try {
      await cargarInicial();
    } catch {
      // El error ya quedó expuesto en estado por cargarInicial.
    }
  }, [cargarInicial]);

  return {
    // Garantía central: `marcadores` siempre se exporta como arreglo.
    marcadores: marcadores || [],
    cargando,
    error,
    estaActualizado,
    reintentar,
  };
}
