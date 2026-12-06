// DigiPhone layer over upstream tools/emu/Arduino_GFX_Library.h.
//
// TamaDigi is laid out for a ROUND 466x466 panel: many screens clear the frame
// to black and then paint their background as a full-size circle centred on the
// panel. On a phone the panel is shown square, so those screens had black
// corners. This header sits ahead of tools/emu on the include path, pulls in
// the upstream canvas under another name, and turns "a background-sized circle
// centred on the panel" into a full-frame fill. Nothing else changes, and no
// upstream file is edited, so updating the vendor/TamaDigi submodule keeps
// working.
#pragma once

#define Arduino_Canvas Arduino_Canvas_Upstream
#include_next "Arduino_GFX_Library.h"
#undef Arduino_Canvas

class Arduino_Canvas : public Arduino_Canvas_Upstream {
public:
  using Arduino_Canvas_Upstream::Arduino_Canvas_Upstream;

  // Background circles are drawn at the panel centre with r = 231 (the panel is
  // 466 px across). Smaller centred circles, such as rings and buttons, keep
  // their shape.
  static constexpr int kBackgroundRadius = 228;

  void fillCircle(int x0, int y0, int r, uint16_t c) {
    if (x0 == _w / 2 && y0 == _h / 2 && r >= kBackgroundRadius) {
      fillScreen(c);
      return;
    }
    Arduino_Canvas_Upstream::fillCircle(x0, y0, r, c);
  }
};
