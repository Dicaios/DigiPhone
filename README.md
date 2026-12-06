# DigiPhone

Mascotas virtuales en el iPhone (y en cualquier móvil), como **web app instalable**.
Sin App Store, sin Mac y sin que caduque a los 7 días.

| Juego | Estado |
|---|---|
| **TamaDigi** | Jugable: sprites, táctil y partida guardada. Sin sonido ni combate entre dispositivos todavía. |
| **Digivice** | Previsto, a partir de [BrickEmuPy](https://github.com/azya52/BrickEmuPy). Necesitará la ROM de tu propio aparato. |

## Instalar en el iPhone

1. Abre la web en **Safari**.
2. Pulsa Compartir → **Añadir a pantalla de inicio**.
3. Ábrela desde el icono. La primera vez descarga los sprites (unos 12 MB); después funciona sin conexión.

La partida se guarda en el propio iPhone (IndexedDB) al salir de la app y cada minuto.
El tiempo sigue corriendo con la app cerrada, como en el aparato real.

## Cómo funciona

[TamaDigi](https://github.com/joop0810/TamaDigi) es un firmware para un ESP32-S3 con pantalla
redonda. Su emulador de escritorio (`tools/emu`) compila el juego **sin modificarlo** y solo
sustituye el hardware. DigiPhone compila ese mismo código a WebAssembly con Emscripten:

- `vendor/TamaDigi`: el repositorio original como submódulo, fijado en v1.2.0. No se toca.
- `games/tamadigi/main_web.cpp`: lo único nuevo en C++. Sustituye a `main_sdl.cpp`: hora real,
  guardado, táctil desde JavaScript y pantalla en un `<canvas>`.
- `site/`: la web. `index.html` es el menú de juegos; cada juego vive en su carpeta.
- `site/tamadigi/loader.js`: monta el almacenamiento, descarga los sprites y arranca el juego.

### Sprites y derechos

Digimon, sus nombres y los sprites son © Bandai / Toei Animation. **Este repositorio no los
contiene ni los publica**: la web los descarga del repositorio original de TamaDigi la primera vez
y los guarda en tu dispositivo. El CI se niega a publicar `.pak`, `.bin` o ROMs.
Proyecto personal y no comercial.

## Compilar en local

```bash
git clone --recurse-submodules https://github.com/Dicaios/DigiPhone.git
cd DigiPhone
# Emscripten: https://emscripten.org/docs/getting_started/downloads.html
source /ruta/a/emsdk/emsdk_env.sh
bash games/tamadigi/build.sh
python3 -m http.server 8000 --directory site    # abre http://localhost:8000
```

Cada push a `main` compila y publica en GitHub Pages (`.github/workflows/pages.yml`).

## Añadir un juego

1. Crea `site/<juego>/index.html` (y su compilación en `games/<juego>/`).
2. Añade su tarjeta en `site/index.html` y sus archivos en `SHELL` de `site/sw.js`.
