// TamaDigi for the browser (WebAssembly).
//
// This replaces only tools/emu/main_sdl.cpp from upstream TamaDigi. The game
// itself (TamaDigi.ino, pet.cpp, battle.cpp, ...) and the hardware stubs in
// tools/emu (Arduino.h, Preferences.h, host_impl.cpp, clock.cpp, ...) are
// compiled unmodified from the vendor/TamaDigi submodule.
//
// What this file adds on top of the desktop emulator:
//   - real wall-clock time, so the pet keeps aging while the page is closed
//     (the desktop emulator starts its RTC at 0 and never applies offline time)
//   - persistence: the NVS image lives in IndexedDB (IDBFS at /data) and is
//     written when the page is hidden and once a minute
//   - touch input comes from JavaScript instead of SDL mouse events
//   - the framebuffer is handed to a <canvas> instead of an SDL texture
//   - no stdin console, no exec()-based crash simulation
//   - Spanish as the default language
// Round-panel backgrounds are squared by overlay/Arduino_GFX_Library.h.
#include <emscripten.h>
#include <ctime>
#include <cstdio>
#include <vector>
#include "Arduino.h"
#include "Arduino_GFX_Library.h"
#include "Preferences.h"
#include "pet.h"
#include "i18n.h"

// --- Arduino runtime globals (main_sdl.cpp defines these on desktop) ---
uint32_t g_seed = 0xC0FFEE;
FakeSerial Serial;
FakeESP ESP;
FakeWire Wire;
volatile int g_touchX = 0, g_touchY = 0;
volatile bool g_touchDown = false;

// There is no serial console in the browser.
int FakeSerial::available() { return 0; }
String FakeSerial::readStringUntil(char) { return String(""); }

// ESP.restart(): the closest thing to a reboot is reloading the page, which
// re-runs setup() and applies offline progression, as a board reboot would.
void FakeESP::restart() {
  EM_ASM({ if (Module.tdRestart) Module.tdRestart(); });
}

// --- the sketch ---
void setup();
void loop();
void emuSetSpriteDir(const char *);
uint32_t rtcEpoch();
void rtcSetEpoch(uint32_t e);
extern Arduino_Canvas *gfx;
extern Pet pet;
extern bool gEmuDebug;

static const int PANEL = 466;
static const char *SAVE_PATH = "/data/tamadigi.nvs";
static std::vector<uint8_t> g_rgba(PANEL * PANEL * 4);
static bool g_started = false;

static void present() {
  if (!gfx || !gfx->frameReady) return;
  gfx->frameReady = false;
  const uint16_t *fb = gfx->buffer();
  uint8_t *o = g_rgba.data();
  for (int i = 0; i < PANEL * PANEL; i++) {
    uint16_t c = fb[i];
    o[0] = ((c >> 11) & 31) * 255 / 31;
    o[1] = ((c >> 5) & 63) * 255 / 63;
    o[2] = (c & 31) * 255 / 31;
    o[3] = 255;
    o += 4;
  }
  EM_ASM({ Module.tdPresent($0, $1); }, g_rgba.data(), PANEL);
}

static void frame() {
  loop();
  present();
}

extern "C" {

// Touch from JavaScript, already converted to panel coordinates (0..465).
// Every change pulses the touch INT, the same way the desktop emulator does
// for mouse events; the sketch ignores the panel until it fires.
EMSCRIPTEN_KEEPALIVE void td_touch(int x, int y, int down) {
  g_touchX = x;
  g_touchY = y;
  g_touchDown = down != 0;
  emuFireInterrupt();
}

// Called when the page is hidden, before unload, and once a minute. Records
// the real time and writes the full game state, then the NVS image to the
// IDBFS file (JavaScript then syncs it to IndexedDB).
EMSCRIPTEN_KEEPALIVE void td_save() {
  if (!g_started) return;
  uint32_t e = rtcEpoch();
  if (e) pet.lastSeenEpoch = e;
  pet.saveNow();
  nvsSave(SAVE_PATH);
}

// Called by JavaScript once IDBFS is mounted and the sprites are in place.
EMSCRIPTEN_KEEPALIVE void td_start() {
  if (g_started) return;
  emuSetSpriteDir("/data/mons");
  nvsLoad(SAVE_PATH);
  // Spanish by default. The game already ships a Spanish translation but
  // defaults to English (LANG_DEFAULT in i18n.h). Only when no language has
  // been saved yet, so a language picked in the game's settings still wins.
  {
    Preferences p;
    p.begin("tamadigi", true);
    bool chosen = p.isKey("lang");
    p.end();
    if (!chosen) setLang(LANG_ES);
  }
  // A real clock, so setup() takes the "RTC has time" path and applies the
  // time that passed while the page was closed (pet.syncClock).
  rtcSetEpoch((uint32_t)time(nullptr));
  setup();
  g_started = true;
  emscripten_set_main_loop(frame, 0, 0);
}

}  // extern "C"

int main() {
  // The emulator-only console commands stay off: this is the player's build.
  gEmuDebug = false;
  // Keep the runtime alive; td_start() is called from JavaScript.
  emscripten_exit_with_live_runtime();
  return 0;
}
