# RutApp Ciudadano

Aplicación móvil de seguimiento de transporte público de recolección **en tiempo real** en Buenaventura (Colombia). Muestra en un mapa los camiones que están en curso, su ruta, distancia y tiempo estimado de llegada (ETA), permitiendo al ciudadano identificar el recorrido más cercano a su ubicación.

> **Aplicación de SOLO LECTURA.** RutApp Ciudadano está diseñada exclusivamente para *consumir* información. No incluye registro de usuarios, ni sistema de Auth, ni base de datos local (SQLite). Todo el estado de los recorridos activos reside en el hook `useRecorridosActivos` y se sincroniza mediante [Supabase Realtime](https://supabase.com/docs/guides/realtime).

---

## Arquitectura y principio rector

- **SOLO LECTURA**: la app no escribe datos. Todo proviene de un único cliente Supabase con anon key.
- **Sin Auth ni registro**: no se autentican usuarios y no se persiste sesión (`persistSession: false`).
- **Sin SQLite**: no hay almacenamiento local; el mapa y las métricas dependen de datos en vivo.
- **Estado en hooks**, no en componentes: `useRecorridosActivos` es la única fuente de los marcadores, hace fetch de `recorridos` (estado `en_curso`, con relaciones embebidas hacia `Rutas`, `vehiculos` y el chofer) y de `posiciones_live`, y mantiene un canal **Realtime** `posiciones-live-ciudadano`.
- **Navegación**: React Navigation (native-stack), no usa expo-router. Flujo raíz: `SafeAreaProvider` → `UbicacionProvider` → `AppNavigator` (pantallas `MapaPublico` y `DetalleRuta`).
- **Ubicación**: se consume únicamente a través del contexto `useUbicacionContext()`.
- **Formatters**: `src/utils/formatters.js` agrupa helpers puros (distancia, hora, ETA por velocidad y conversión de shape GeoJSON `LineString` → coordenadas de mapa).

---

## Stack tecnológico

| Capa | Tecnología |
| --- | --- |
| Plataforma | [Expo](https://expo.dev) SDK 55 / React Native 0.83 / React 19.2 |
| Lenguaje | JavaScript / JSX (sin TypeScript) |
| Maps | `react-native-maps` (PROVIDER_GOOGLE) |
| Backend en vivo | Supabase (anon key) + Realtime |
| Navegación | `@react-navigation/native` y `@react-navigation/native-stack` |
| Gestor de paquetes | **pnpm** |

---

## Configuración y despliegue local

> **Usa `pnpm`.** El proyecto define `node-linker=hoisted` en `.npmrc`; respeta este ajuste. No uses npm/yarn de forma indiscriminada, pues podrían no respetar la estructura de dependencias hoisteadas de Expo.

1. Instala dependencias:

   ```bash
   pnpm install
   ```

2. Crea tu archivo `.env` a partir de las variables documentadas en [Variables de entorno](#variables-de-entorno).

3. Las carpetas `/android` e `/ios` **no existen en el repositorio** (están gitignored). Antes de cualquier build local o release, genera los proyectos nativos:

   ```bash
   npx expo prebuild
   ```

   Esto además requiere sincronizar el Google Maps API key declarado en `app.json`.

4. Ejecuta la app en desarrollo o genera el APK release:

   ```bash
   pnpm start              # Metro / servidor de desarrollo
   pnpm android            # expo run:android (requiere /android generado)
   pnpm ios                # expo run:ios (requiere /ios generado)
   pnpm android:release    # APK Release autónomo (gradlew assembleRelease)
   ```

### Nota sobre mapas y dev build

`react-native-maps` (PROVIDER_GOOGLE) junto con `expo-build-properties` requieren un **dev build**; en Expo Go los mapas pueden no renderizarse correctamente.

---

## Variables de entorno

Las variables se cargan desde un archivo `.env` en la raíz. Deben tener el prefijo `EXPO_PUBLIC_` para que Expo las inlinice durante el build.

> **⚠️ ¡No subas `.env` al repositorio!** Está gitignored porque contiene credenciales reales. Si se filtra, revócalas y regenera las claves.

| Variable | ¿Obligatoria? | Uso |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Sí | URL del proyecto Supabase |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Sí | Clave pública (anon) para el cliente de solo lectura |

Estas dos variables las consume el código en `src/api/supabaseClient.js`. Nota: `app.json` mantiene una API key de Google Maps (config de `react-native-maps`/`googleMaps`) que ya está versionada; no la dupliques en otros lugares ni la expongas en resultados.
