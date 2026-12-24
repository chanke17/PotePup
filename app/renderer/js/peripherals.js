/* PotePup V2 Realistic 3D Mechanical Keyboard + 3D Wireless Mouse + Pooled 3D Keycap Bubbles
 * Enlarged (~1.44x) 61-Key 60% Custom ANSI Mechanical Keyboard (-31.2 deg, origin 238,410, 212x92)
 * with angled machined aluminum/cream wedge case, recessed dark switch plate, high-profile
 * trapezoidal sculpted keycaps, perspective-aligned legends, long-travel vertical depression,
 * warm amber switch backlight, tucked 3D wireless mouse (458, 279), and 24-slot 3D keycap bubbles.
 */
(function (global) {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var STAGE_W = 540;
  var STAGE_H = 472;

  var TILT_RAD = (-31.2 * Math.PI) / 180;
  var UX = Math.cos(TILT_RAD);
  var UY = Math.sin(TILT_RAD);
  var VX = 0.57;
  var VY = 0.445;

  var KB_OX = 238;
  var KB_OY = 410;
  var KB_LEN = 212;
  var KB_DEP = 92;
  var CASE_H_FRONT = 10.6; // Spacebar side (closer to dog's chest)
  var CASE_H_REAR = 16.0;  // Number/Esc side (elevated typing angle)
  var CAP_HEIGHT = 6.2;    // Sculpted high-profile OEM/SA mechanical keycap height
  var CAP_TRAVEL = 4.75;   // Crisp long-travel vertical bottom-out stroke

  var MOUSE_CX = 459;
  var MOUSE_CY = 286;
  var MOUSE_V_LEN = Math.hypot(VX, VY) || 1;
  var MOUSE_EVX = VX / MOUSE_V_LEN; // +37.98 deg, strictly parallel to 1.44x keyboard right edge
  var MOUSE_EVY = VY / MOUSE_V_LEN;
  var MOUSE_EUX = UX;               // -31.2 deg, coplanar with desk & keyboard rows
  var MOUSE_EUY = UY;
  var MOUSE_HALF_L = 28.5;          // 57.0px length
  var MOUSE_HALF_W = 18.2;          // ~34.0px perpendicular width (~2.95 keycaps, aspect ~1.675:1)
  var MOUSE_ROT_DEG = (Math.atan2(MOUSE_EVY, MOUSE_EVX) * 180) / Math.PI;

  function mousePlanW(s) {
    var u = Math.max(0, 1 - s * s);
    var base = Math.sqrt(u);
    var sculpt = 1.0 - 0.10 * s + 0.045 * u * (s < 0 ? 1.0 : 0.25);
    return base * sculpt;
  }

  function mouseRimZ(s) {
    var u = Math.max(0, 1 - s * s);
    // Clear 3D tucked-in side-skirt elevation: ~7.8px along mid/palm flank, tapering cleanly to ~2.8px at diving nose
    return 2.6 + 5.2 * u * (1.0 - 0.24 * s);
  }

  function mouseSpineZ(s) {
    var u = Math.max(0, 1 - s * s);
    // Smooth semi-ellipsoid dome (exponent 0.54 -> silky C2 rear butt & plump palm crest, diving front nose)
    var dome = Math.pow(u, 0.54);
    var hump = 1.0 - 0.30 * s + 0.14 * Math.exp(-Math.pow((s + 0.26) / 0.55, 2));
    return 16.4 * dome * hump;
  }

  function mouseDomeZ(s, wFrac) {
    var wf = Math.max(-1, Math.min(1, wFrac));
    var zr = mouseRimZ(s);
    var zs = Math.max(zr, mouseSpineZ(s));
    var arch = Math.pow(Math.max(0, 1 - wf * wf), 0.56);
    return zr + (zs - zr) * arch;
  }

  function mousePt3(s, w, z) {
    return {
      x: s * MOUSE_HALF_L * MOUSE_EVX + w * MOUSE_HALF_W * MOUSE_EUX,
      y: s * MOUSE_HALF_L * MOUSE_EVY + w * MOUSE_HALF_W * MOUSE_EUY - (z || 0)
    };
  }

  function mouseSurfPt(s, wFrac, zExtra) {
    var w = wFrac * mousePlanW(s);
    var z = mouseDomeZ(s, wFrac) + (zExtra || 0);
    return mousePt3(s, w, z);
  }

  function mouseSeamS(wFrac) {
    return 0.12 - 0.075 * wFrac * wFrac;
  }

  function smoothClosedPath(pts) {
    var n = pts.length;
    if (n < 3) return polyPath(pts);
    var parts = [];
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n];
      var p1 = pts[i];
      var p2 = pts[(i + 1) % n];
      var p3 = pts[(i + 2) % n];
      if (i === 0) {
        parts.push("M" + p1.x.toFixed(2) + "," + p1.y.toFixed(2));
      }
      var c1x = p1.x + (p2.x - p0.x) / 6;
      var c1y = p1.y + (p2.y - p0.y) / 6;
      var c2x = p2.x - (p3.x - p1.x) / 6;
      var c2y = p2.y - (p3.y - p1.y) / 6;
      parts.push(
        "C" + c1x.toFixed(2) + "," + c1y.toFixed(2) +
        " " + c2x.toFixed(2) + "," + c2y.toFixed(2) +
        " " + p2.x.toFixed(2) + "," + p2.y.toFixed(2)
      );
    }
    parts.push("Z");
    return parts.join(" ");
  }

  function smoothOpenPath(pts) {
    var n = pts.length;
    if (n < 2) return "";
    if (n === 2) {
      return "M" + pts[0].x.toFixed(2) + "," + pts[0].y.toFixed(2) +
        " L" + pts[1].x.toFixed(2) + "," + pts[1].y.toFixed(2);
    }
    var parts = ["M" + pts[0].x.toFixed(2) + "," + pts[0].y.toFixed(2)];
    for (var i = 0; i < n - 1; i++) {
      var p0 = pts[i === 0 ? 0 : i - 1];
      var p1 = pts[i];
      var p2 = pts[i + 1];
      var p3 = pts[i + 2 < n ? i + 2 : n - 1];
      var c1x = p1.x + (p2.x - p0.x) / 6;
      var c1y = p1.y + (p2.y - p0.y) / 6;
      var c2x = p2.x - (p3.x - p1.x) / 6;
      var c2y = p2.y - (p3.y - p1.y) / 6;
      parts.push(
        "C" + c1x.toFixed(2) + "," + c1y.toFixed(2) +
        " " + c2x.toFixed(2) + "," + c2y.toFixed(2) +
        " " + p2.x.toFixed(2) + "," + p2.y.toFixed(2)
      );
    }
    return parts.join(" ");
  }

  var KEY_ROWS = [
    [
      { code: "ControlLeft", label: "CTRL", capText: "CTRL", w: 1.25, hand: "left", tone: "mod" },
      { code: "MetaLeft", label: "⌘", capText: "⌘", w: 1.25, hand: "left", tone: "mod" },
      { code: "AltLeft", label: "⌥", capText: "⌥", w: 1.25, hand: "left", tone: "mod" },
      { code: "Space", label: "Space", capText: "SPACE", w: 6.25, hand: "space", tone: "space" },
      { code: "AltRight", label: "⌥", capText: "⌥", w: 1.25, hand: "right", tone: "mod" },
      { code: "MetaRight", label: "⌘", capText: "⌘", w: 1.25, hand: "right", tone: "mod" },
      { code: "ContextMenu", label: "Fn", capText: "FN", w: 1.25, hand: "right", tone: "mod" },
      { code: "ControlRight", label: "CTRL", capText: "CTRL", w: 1.25, hand: "right", tone: "mod" }
    ],
    [
      { code: "ShiftLeft", label: "⇧", capText: "SHIFT", w: 2.25, hand: "left", tone: "mod" },
      { code: "KeyZ", label: "Z", capText: "Z", w: 1, hand: "left" },
      { code: "KeyX", label: "X", capText: "X", w: 1, hand: "left" },
      { code: "KeyC", label: "C", capText: "C", w: 1, hand: "left" },
      { code: "KeyV", label: "V", capText: "V", w: 1, hand: "left" },
      { code: "KeyB", label: "B", capText: "B", w: 1, hand: "left" },
      { code: "KeyN", label: "N", capText: "N", w: 1, hand: "right" },
      { code: "KeyM", label: "M", capText: "M", w: 1, hand: "right" },
      { code: "Comma", label: ",", capText: ",", w: 1, hand: "right" },
      { code: "Period", label: ".", capText: ".", w: 1, hand: "right" },
      { code: "Slash", label: "/", capText: "/", w: 1, hand: "right" },
      { code: "ShiftRight", label: "⇧", capText: "SHIFT", w: 2.75, hand: "right", tone: "mod" }
    ],
    [
      { code: "CapsLock", label: "Caps", capText: "CAPS", w: 1.75, hand: "left", tone: "mod" },
      { code: "KeyA", label: "A", capText: "A", w: 1, hand: "left" },
      { code: "KeyS", label: "S", capText: "S", w: 1, hand: "left" },
      { code: "KeyD", label: "D", capText: "D", w: 1, hand: "left" },
      { code: "KeyF", label: "F", capText: "F", w: 1, hand: "left" },
      { code: "KeyG", label: "G", capText: "G", w: 1, hand: "left" },
      { code: "KeyH", label: "H", capText: "H", w: 1, hand: "right" },
      { code: "KeyJ", label: "J", capText: "J", w: 1, hand: "right" },
      { code: "KeyK", label: "K", capText: "K", w: 1, hand: "right" },
      { code: "KeyL", label: "L", capText: "L", w: 1, hand: "right" },
      { code: "Semicolon", label: ";", capText: ";", w: 1, hand: "right" },
      { code: "Quote", label: "'", capText: "'", w: 1, hand: "right" },
      { code: "Enter", label: "⏎", capText: "⏎", w: 2.25, hand: "right", tone: "accent" }
    ],
    [
      { code: "Tab", label: "Tab", capText: "TAB", w: 1.5, hand: "left", tone: "mod" },
      { code: "KeyQ", label: "Q", capText: "Q", w: 1, hand: "left" },
      { code: "KeyW", label: "W", capText: "W", w: 1, hand: "left" },
      { code: "KeyE", label: "E", capText: "E", w: 1, hand: "left" },
      { code: "KeyR", label: "R", capText: "R", w: 1, hand: "left" },
      { code: "KeyT", label: "T", capText: "T", w: 1, hand: "left" },
      { code: "KeyY", label: "Y", capText: "Y", w: 1, hand: "right" },
      { code: "KeyU", label: "U", capText: "U", w: 1, hand: "right" },
      { code: "KeyI", label: "I", capText: "I", w: 1, hand: "right" },
      { code: "KeyO", label: "O", capText: "O", w: 1, hand: "right" },
      { code: "KeyP", label: "P", capText: "P", w: 1, hand: "right" },
      { code: "BracketLeft", label: "[", capText: "[", w: 1, hand: "right" },
      { code: "BracketRight", label: "]", capText: "]", w: 1, hand: "right" },
      { code: "Backslash", label: "\\", capText: "\\", w: 1.5, hand: "right", tone: "mod" }
    ],
    [
      { code: "Escape", label: "Esc", capText: "ESC", w: 1, hand: "left", tone: "accent" },
      { code: "Digit1", label: "1", capText: "1", w: 1, hand: "left" },
      { code: "Digit2", label: "2", capText: "2", w: 1, hand: "left" },
      { code: "Digit3", label: "3", capText: "3", w: 1, hand: "left" },
      { code: "Digit4", label: "4", capText: "4", w: 1, hand: "left" },
      { code: "Digit5", label: "5", capText: "5", w: 1, hand: "left" },
      { code: "Digit6", label: "6", capText: "6", w: 1, hand: "right" },
      { code: "Digit7", label: "7", capText: "7", w: 1, hand: "right" },
      { code: "Digit8", label: "8", capText: "8", w: 1, hand: "right" },
      { code: "Digit9", label: "9", capText: "9", w: 1, hand: "right" },
      { code: "Digit0", label: "0", capText: "0", w: 1, hand: "right" },
      { code: "Minus", label: "-", capText: "-", w: 1, hand: "right" },
      { code: "Equal", label: "=", capText: "=", w: 1, hand: "right" },
      { code: "Backspace", label: "⌫", capText: "⌫", w: 2, hand: "right", tone: "mod" }
    ]
  ];

  // Custom warm-cream mechanical keycap colorway harmonized with PotePup's hand-drawn ink palette
  var KEYCAP_PALETTES = {
    alpha: {
      top: "#FFFBF4",
      topLit: "#FFD882",
      leftWall: "#E7D5C0",
      frontWall: "#CFAF8E",
      wallLit: "#DF9A44",
      legend: "#3E2C1E",
      legendLit: "#2C1B0D",
      hi: "rgba(255, 255, 255, 0.90)"
    },
    mod: {
      top: "#EAE0D2",
      topLit: "#FFD37C",
      leftWall: "#CCB8A1",
      frontWall: "#B1987E",
      wallLit: "#D7923E",
      legend: "#443225",
      legendLit: "#2B1A0D",
      hi: "rgba(255, 252, 246, 0.72)"
    },
    space: {
      top: "#FBF2E4",
      topLit: "#FFD680",
      leftWall: "#E2CCB2",
      frontWall: "#C8AA88",
      wallLit: "#DC9640",
      legend: "#7B614C",
      legendLit: "#3D2411",
      hi: "rgba(255, 255, 255, 0.85)"
    },
    accent: {
      top: "#F09B54",
      topLit: "#FFCB68",
      leftWall: "#D27732",
      frontWall: "#B55F20",
      wallLit: "#E58A28",
      legend: "#FFFBF5",
      legendLit: "#3A1F0A",
      hi: "rgba(255, 244, 224, 0.62)"
    }
  };

  var CODE_ALIASES = {
    Backquote: { target: "Escape", label: "`" },
    Delete: { target: "Backspace", label: "⌦" },
    ArrowUp: { target: "ShiftRight", label: "↑" },
    ArrowLeft: { target: "AltRight", label: "←" },
    ArrowDown: { target: "ContextMenu", label: "↓" },
    ArrowRight: { target: "ControlRight", label: "→" },
    OSLeft: { target: "MetaLeft", label: "⌘" },
    OSRight: { target: "MetaRight", label: "⌘" },
    NumpadEnter: { target: "Enter", label: "⏎" },
    Numpad0: { target: "Digit0", label: "0" },
    Numpad1: { target: "Digit1", label: "1" },
    Numpad2: { target: "Digit2", label: "2" },
    Numpad3: { target: "Digit3", label: "3" },
    Numpad4: { target: "Digit4", label: "4" },
    Numpad5: { target: "Digit5", label: "5" },
    Numpad6: { target: "Digit6", label: "6" },
    Numpad7: { target: "Digit7", label: "7" },
    Numpad8: { target: "Digit8", label: "8" },
    Numpad9: { target: "Digit9", label: "9" },
    F1: { target: "Digit1", label: "F1" },
    F2: { target: "Digit2", label: "F2" },
    F3: { target: "Digit3", label: "F3" },
    F4: { target: "Digit4", label: "F4" },
    F5: { target: "Digit5", label: "F5" },
    F6: { target: "Digit6", label: "F6" },
    F7: { target: "Digit7", label: "F7" },
    F8: { target: "Digit8", label: "F8" },
    F9: { target: "Digit9", label: "F9" },
    F10: { target: "Digit0", label: "F10" },
    F11: { target: "Minus", label: "F11" },
    F12: { target: "Equal", label: "F12" }
  };

  var BUBBLE_POOL_SIZE = 24;
  var CASCADE_OFFSETS = [-18, 19, -34, 34, -6, 26, -26, 10, -40, 40];

  var BUBBLE_STYLES = {
    alpha: {
      faceGrad: "url(#pote-bub-face-alpha)",
      skirt: "#C9A57C",
      stroke: "#2C1E14",
      text: "#241911",
      hi: "rgba(255, 255, 255, 0.94)"
    },
    accent: {
      faceGrad: "url(#pote-bub-face-accent)",
      skirt: "#C56B27",
      stroke: "#2E1C0E",
      text: "#2A180A",
      hi: "rgba(255, 251, 240, 0.88)"
    },
    mod: {
      faceGrad: "url(#pote-bub-face-mod)",
      skirt: "#B3926D",
      stroke: "#2C1E14",
      text: "#2E2015",
      hi: "rgba(255, 250, 242, 0.82)"
    },
    mouse: {
      faceGrad: "url(#pote-bub-face-mouse)",
      skirt: "#C98D59",
      stroke: "#2C1E14",
      text: "#2A1B10",
      hi: "rgba(255, 251, 245, 0.88)"
    }
  };

  var ACCENT_KEY_CODES = new Set(["Enter", "NumpadEnter", "Escape", "Space"]);
  var MOD_KEY_CODES = new Set([
    "Backspace", "Delete", "Tab", "CapsLock",
    "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight",
    "AltLeft", "AltRight", "MetaLeft", "MetaRight", "OSLeft", "OSRight",
    "ContextMenu", "Backslash",
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
    "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12"
  ]);

  function caseHAt(v) {
    var t = Math.max(0, Math.min(1, v / KB_DEP));
    return CASE_H_FRONT + (CASE_H_REAR - CASE_H_FRONT) * t;
  }

  function kbPt(u, v, z) {
    return {
      x: KB_OX + u * UX + v * VX,
      y: KB_OY + u * UY + v * VY - (z || 0)
    };
  }

  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          el.setAttribute(k, String(attrs[k]));
        }
      }
    }
    return el;
  }

  function roundedQuadPath(p0, p1, p2, p3, radius) {
    var pts = [p0, p1, p2, p3];
    var parts = [];
    for (var i = 0; i < 4; i++) {
      var prev = pts[(i + 3) % 4];
      var cur = pts[i];
      var next = pts[(i + 1) % 4];
      var d1x = prev.x - cur.x, d1y = prev.y - cur.y;
      var d2x = next.x - cur.x, d2y = next.y - cur.y;
      var l1 = Math.hypot(d1x, d1y) || 1;
      var l2 = Math.hypot(d2x, d2y) || 1;
      var r = Math.min(radius, l1 * 0.36, l2 * 0.36);
      var ax = cur.x + (d1x / l1) * r;
      var ay = cur.y + (d1y / l1) * r;
      var bx = cur.x + (d2x / l2) * r;
      var by = cur.y + (d2y / l2) * r;
      parts.push((i === 0 ? "M" : "L") + ax.toFixed(2) + "," + ay.toFixed(2));
      parts.push("Q" + cur.x.toFixed(2) + "," + cur.y.toFixed(2) + " " + bx.toFixed(2) + "," + by.toFixed(2));
    }
    parts.push("Z");
    return parts.join(" ");
  }

  function setAttr(el, name, val) {
    if (!el) return;
    var cache = el.__ppAttr;
    if (!cache) cache = el.__ppAttr = {};
    if (cache[name] !== val) {
      cache[name] = val;
      el.setAttribute(name, val);
    }
  }

  function quadPath4(x0, y0, x1, y1, x2, y2, x3, y3) {
    return (
      "M" + x0.toFixed(2) + "," + y0.toFixed(2) +
      " L" + x1.toFixed(2) + "," + y1.toFixed(2) +
      " L" + x2.toFixed(2) + "," + y2.toFixed(2) +
      " L" + x3.toFixed(2) + "," + y3.toFixed(2) + " Z"
    );
  }

  function polyPath(pts) {
    return pts.map(function (p, idx) {
      return (idx === 0 ? "M" : "L") + p.x.toFixed(2) + "," + p.y.toFixed(2);
    }).join(" ") + " Z";
  }

  function lerpHex(hexA, hexB, t) {
    var a = parseInt(hexA.slice(1), 16);
    var b = parseInt(hexB.slice(1), 16);
    var ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    var br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    var r = Math.round(ar + (br - ar) * t);
    var g = Math.round(ag + (bg - ag) * t);
    var bl = Math.round(ab + (bb - ab) * t);
    return "rgb(" + r + "," + g + "," + bl + ")";
  }

  function normalizeCode(raw) {
    if (!raw) return "";
    var s = String(raw).trim();
    if (s.length === 1) {
      var up = s.toUpperCase();
      if (up >= "A" && up <= "Z") return "Key" + up;
      if (up >= "0" && up <= "9") return "Digit" + up;
      if (s === " ") return "Space";
    }
    return s;
  }

  function computeLegendFontSize(capText, keyWUnits) {
    var txt = String(capText || "");
    var len = txt.length;
    if (txt === "SPACE") return 5.1;
    if (len <= 1) {
      if (txt === "⏎" || txt === "⌫" || txt === "⌘" || txt === "⌥") return 6.3;
      return 6.75;
    }
    if (len === 2) return 4.75;
    if (len === 3) return keyWUnits <= 1.1 ? 4.05 : 4.6;
    if (len === 4) return keyWUnits <= 1.3 ? 3.8 : 4.5;
    return 4.55;
  }

  class PetPeripherals {
    constructor(svgNode, bubblesSvgNode) {
      this.svg = svgNode;
      this.bubblesSvg = bubblesSvgNode || null;
      this.keys = [];
      this.keyByCode = {};
      this.visible = true;
      this.showBubbles = true;
      this.mouseClickBubbles = true;
      this.showShadow = true;
      this.horizontalFlip = false;
      this.kbTheme = "cream";
      this.rgbMode = "off";
      this.rgbTime = 0;
      this._rgbOut = { color: null, opacity: 0 };
      this._themeRefs = {};

      this.mouseLeftGlow = 0;
      this.mouseRightGlow = 0;
      this.mouseMiddleGlow = 0;
      this.mouseLeftHeld = false;
      this.mouseRightHeld = false;
      this.mouseBaseOffsetX = 0;
      this.mouseBaseOffsetY = 0;
      this.mouseOffsetX = 0;
      this.mouseOffsetY = 0;
      this.mouseActive = false;

      this.onKeyClick = null;
      this.onMouseClick = null;

      this.bubblePool = [];
      this.bubbleCursor = 0;
      this.cascadeIdx = 0;
      this.lastBubbleSpawnMs = 0;

      this._buildSvgScene();
      this._buildBubblePool();
    }

    _buildSvgScene() {
      var svg = this.svg;
      svg.setAttribute("viewBox", "0 0 " + STAGE_W + " " + STAGE_H);
      svg.innerHTML = "";

      var defs = svgEl("defs");

      // L0 ultra-soft warm-brown desktop ground shadows
      var gradDogAmb = svgEl("radialGradient", { id: "pote-shadow-dog-amb", cx: "50%", cy: "50%", r: "50%" });
      gradDogAmb.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#261A10", "stop-opacity": "0.105" }));
      gradDogAmb.appendChild(svgEl("stop", { offset: "36%", "stop-color": "#261A10", "stop-opacity": "0.065" }));
      gradDogAmb.appendChild(svgEl("stop", { offset: "66%", "stop-color": "#261A10", "stop-opacity": "0.026" }));
      gradDogAmb.appendChild(svgEl("stop", { offset: "88%", "stop-color": "#261A10", "stop-opacity": "0.006" }));
      gradDogAmb.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#261A10", "stop-opacity": "0" }));
      defs.appendChild(gradDogAmb);

      var gradDogCore = svgEl("radialGradient", { id: "pote-shadow-dog-core", cx: "50%", cy: "50%", r: "50%" });
      gradDogCore.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#23170D", "stop-opacity": "0.075" }));
      gradDogCore.appendChild(svgEl("stop", { offset: "52%", "stop-color": "#23170D", "stop-opacity": "0.030" }));
      gradDogCore.appendChild(svgEl("stop", { offset: "82%", "stop-color": "#23170D", "stop-opacity": "0.006" }));
      gradDogCore.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#23170D", "stop-opacity": "0" }));
      defs.appendChild(gradDogCore);

      var gradKb = svgEl("radialGradient", { id: "pote-shadow-kb", cx: "50%", cy: "50%", r: "50%" });
      gradKb.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#261A10", "stop-opacity": "0.17" }));
      gradKb.appendChild(svgEl("stop", { offset: "48%", "stop-color": "#261A10", "stop-opacity": "0.088" }));
      gradKb.appendChild(svgEl("stop", { offset: "80%", "stop-color": "#261A10", "stop-opacity": "0.022" }));
      gradKb.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#261A10", "stop-opacity": "0" }));
      defs.appendChild(gradKb);

      var gradMouseSh = svgEl("radialGradient", { id: "pote-shadow-mouse", cx: "50%", cy: "50%", r: "50%" });
      gradMouseSh.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#261A10", "stop-opacity": "0.24" }));
      gradMouseSh.appendChild(svgEl("stop", { offset: "48%", "stop-color": "#261A10", "stop-opacity": "0.11" }));
      gradMouseSh.appendChild(svgEl("stop", { offset: "80%", "stop-color": "#261A10", "stop-opacity": "0.025" }));
      gradMouseSh.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#261A10", "stop-opacity": "0" }));
      defs.appendChild(gradMouseSh);

      // Machined mechanical keyboard case gradients
      var kbTopGrad = svgEl("linearGradient", { id: "pote-kb-top", x1: "0%", y1: "0%", x2: "100%", y2: "100%" });
      kbTopGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#FCF4E8" }));
      kbTopGrad.appendChild(svgEl("stop", { offset: "52%", "stop-color": "#F5E4CF" }));
      kbTopGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#E8CEB2" }));
      defs.appendChild(kbTopGrad);

      var kbWallLeftGrad = svgEl("linearGradient", { id: "pote-kb-wall-left", x1: "0%", y1: "0%", x2: "0%", y2: "100%" });
      kbWallLeftGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#E9D1B6" }));
      kbWallLeftGrad.appendChild(svgEl("stop", { offset: "52%", "stop-color": "#D8B794" }));
      kbWallLeftGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#C19B74" }));
      defs.appendChild(kbWallLeftGrad);

      var kbWallFrontGrad = svgEl("linearGradient", { id: "pote-kb-wall-front", x1: "0%", y1: "0%", x2: "0%", y2: "100%" });
      kbWallFrontGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#D4B08B" }));
      kbWallFrontGrad.appendChild(svgEl("stop", { offset: "48%", "stop-color": "#BF956E" }));
      kbWallFrontGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#A37852" }));
      defs.appendChild(kbWallFrontGrad);

      // Deep warm charcoal-espresso recessed switch plate
      var kbPlateGrad = svgEl("linearGradient", { id: "pote-kb-plate", x1: "0%", y1: "0%", x2: "100%", y2: "100%" });
      kbPlateGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#2E221B" }));
      kbPlateGrad.appendChild(svgEl("stop", { offset: "55%", "stop-color": "#3C2D24" }));
      kbPlateGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#4A382D" }));
      defs.appendChild(kbPlateGrad);

      // 3D Semi-Ellipsoid Wireless Mouse Gradients (zero live filters, pure multi-stop GPU SVG!)
      var mouseTopGrad = svgEl("radialGradient", {
        id: "pote-mouse-top",
        cx: "38%", cy: "26%", r: "74%",
        fx: "34%", fy: "20%"
      });
      mouseTopGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#FFFFFF" }));
      mouseTopGrad.appendChild(svgEl("stop", { offset: "26%", "stop-color": "#FFFDF9" }));
      mouseTopGrad.appendChild(svgEl("stop", { offset: "58%", "stop-color": "#FAF1E4" }));
      mouseTopGrad.appendChild(svgEl("stop", { offset: "84%", "stop-color": "#EDE0CE" }));
      mouseTopGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#DEC9B2" }));
      defs.appendChild(mouseTopGrad);

      var mouseDomeShadeGrad = svgEl("linearGradient", {
        id: "pote-mouse-dome-shade",
        x1: "82%", y1: "12%", x2: "18%", y2: "92%"
      });
      mouseDomeShadeGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#B39374", "stop-opacity": "0" }));
      mouseDomeShadeGrad.appendChild(svgEl("stop", { offset: "52%", "stop-color": "#B39374", "stop-opacity": "0.04" }));
      mouseDomeShadeGrad.appendChild(svgEl("stop", { offset: "80%", "stop-color": "#9B7B5C", "stop-opacity": "0.20" }));
      mouseDomeShadeGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#7E5E42", "stop-opacity": "0.36" }));
      defs.appendChild(mouseDomeShadeGrad);

      var mouseSpecGrad = svgEl("linearGradient", {
        id: "pote-mouse-spec",
        x1: "12%", y1: "10%", x2: "90%", y2: "90%"
      });
      mouseSpecGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#FFFFFF", "stop-opacity": "0.94" }));
      mouseSpecGrad.appendChild(svgEl("stop", { offset: "48%", "stop-color": "#FFFDF8", "stop-opacity": "0.72" }));
      mouseSpecGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#FFFFFF", "stop-opacity": "0.0" }));
      defs.appendChild(mouseSpecGrad);

      var mouseSkirtGrad = svgEl("linearGradient", {
        id: "pote-mouse-skirt",
        x1: "0%", y1: "0%", x2: "100%", y2: "100%"
      });
      mouseSkirtGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#DFD3C7" }));
      mouseSkirtGrad.appendChild(svgEl("stop", { offset: "52%", "stop-color": "#C7B7A7" }));
      mouseSkirtGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#A79482" }));
      defs.appendChild(mouseSkirtGrad);

      var wheelGrad = svgEl("linearGradient", {
        id: "pote-mouse-wheel",
        x1: "0%", y1: "0%", x2: "100%", y2: "100%"
      });
      wheelGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#F7C483" }));
      wheelGrad.appendChild(svgEl("stop", { offset: "48%", "stop-color": "#E89548" }));
      wheelGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#B96926" }));
      defs.appendChild(wheelGrad);

      this._themeRefs = {
        kbTopGrad: kbTopGrad,
        kbWallLeftGrad: kbWallLeftGrad,
        kbWallFrontGrad: kbWallFrontGrad,
        kbPlateGrad: kbPlateGrad,
        mouseTopGrad: mouseTopGrad,
        mouseSkirtGrad: mouseSkirtGrad,
        wheelGrad: wheelGrad,
        feetEls: []
      };

      var mouseAuraGrad = svgEl("radialGradient", { id: "pote-mouse-aura", cx: "50%", cy: "50%", r: "50%" });
      mouseAuraGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#FFC866", "stop-opacity": "0.46" }));
      mouseAuraGrad.appendChild(svgEl("stop", { offset: "58%", "stop-color": "#F8B956", "stop-opacity": "0.18" }));
      mouseAuraGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#F8B956", "stop-opacity": "0" }));
      defs.appendChild(mouseAuraGrad);

      this.mouseShellClipPathEl = svgEl("path", { d: "" });
      var mouseClip = svgEl("clipPath", { id: "pote-mouse-shell-clip" });
      mouseClip.appendChild(this.mouseShellClipPathEl);
      defs.appendChild(mouseClip);

      // Pure radial-gradient warm amber mechanical switch backlight (zero live feGaussianBlur overhead!)
      var keyGlowGrad = svgEl("radialGradient", { id: "pote-key-glow-grad", cx: "50%", cy: "50%", r: "56%" });
      keyGlowGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#FFD166", "stop-opacity": "0.95" }));
      keyGlowGrad.appendChild(svgEl("stop", { offset: "58%", "stop-color": "#FFB340", "stop-opacity": "0.58" }));
      keyGlowGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#FFA020", "stop-opacity": "0" }));
      defs.appendChild(keyGlowGrad);

      svg.appendChild(defs);

      // L0 Ground Shadows (centered beneath dog at DOG_X=18, DOG_Y=6 + enlarged peripherals)
      this.shadowGroup = svgEl("g", { id: "layer-ground-shadow", "pointer-events": "none" });
      this.shadowGroup.appendChild(svgEl("ellipse", {
        cx: 210, cy: 376, rx: 146, ry: 23,
        transform: "rotate(-2.2 210 376)",
        fill: "url(#pote-shadow-dog-amb)"
      }));
      this.shadowGroup.appendChild(svgEl("ellipse", {
        cx: 212, cy: 375, rx: 100, ry: 12,
        transform: "rotate(-2.2 212 375)",
        fill: "url(#pote-shadow-dog-core)"
      }));

      this.kbShadowEl = svgEl("ellipse", {
        cx: 356, cy: 382, rx: 142, ry: 34,
        transform: "rotate(-29 356 382)",
        fill: "url(#pote-shadow-kb)"
      });
      this.shadowGroup.appendChild(this.kbShadowEl);

      this.mouseShadowEl = svgEl("ellipse", {
        cx: MOUSE_CX + 1.2, cy: MOUSE_CY + 3.2, rx: 32.5, ry: 17.5,
        transform: "rotate(" + MOUSE_ROT_DEG.toFixed(1) + " " + (MOUSE_CX + 1.2) + " " + (MOUSE_CY + 3.2) + ")",
        fill: "url(#pote-shadow-mouse)"
      });
      this.shadowGroup.appendChild(this.mouseShadowEl);
      svg.appendChild(this.shadowGroup);

      // L6 Peripherals (below dog SVG so paws land cleanly on keycaps & mouse!)
      this.periphGroup = svgEl("g", { id: "layer-peripherals" });
      this._buildKeyboardSvg(this.periphGroup);
      this._buildMouseSvg(this.periphGroup);
      svg.appendChild(this.periphGroup);
    }

    _buildKeyboardSvg(parent) {
      var ink = "#261C14";
      var kbGroup = svgEl("g", { id: "svg-keyboard" });

      var h0 = caseHAt(0);
      var h1 = caseHAt(KB_DEP);

      var b0 = kbPt(0, 0, 0);
      var b1 = kbPt(KB_LEN, 0, 0);
      var b2 = kbPt(KB_LEN, KB_DEP, 0);
      var b3 = kbPt(0, KB_DEP, 0);

      var t0 = kbPt(0, 0, h0);
      var t1 = kbPt(KB_LEN, 0, h0);
      var t2 = kbPt(KB_LEN, KB_DEP, h1);
      var t3 = kbPt(0, KB_DEP, h1);

      // 1) Crisp desk-contact shadow right along the bottom base silhouette
      var sh0 = kbPt(1, 1, -2.0);
      var sh1 = kbPt(KB_LEN + 2, 1, -2.0);
      var sh2 = kbPt(KB_LEN + 2.5, KB_DEP + 2.2, -2.6);
      var sh3 = kbPt(0.5, KB_DEP + 2.2, -2.6);
      kbGroup.appendChild(svgEl("path", {
        d: roundedQuadPath(sh0, sh1, sh2, sh3, 9.0),
        fill: "rgba(38, 26, 16, 0.16)",
        stroke: "none"
      }));

      // 2) Subtle angled rubberized flip-out foot wedges under the elevated rear edge
      var ftL0 = kbPt(10, KB_DEP - 3, 2.2);
      var ftL1 = kbPt(28, KB_DEP - 3, 2.2);
      var ftL2 = kbPt(27, KB_DEP - 1, -1.6);
      var ftL3 = kbPt(11, KB_DEP - 1, -1.6);
      var ftR0 = kbPt(KB_LEN - 28, KB_DEP - 3, 2.2);
      var ftR1 = kbPt(KB_LEN - 10, KB_DEP - 3, 2.2);
      var ftR2 = kbPt(KB_LEN - 11, KB_DEP - 1, -1.6);
      var ftR3 = kbPt(KB_LEN - 27, KB_DEP - 1, -1.6);
      var footLEl = svgEl("path", {
        d: polyPath([ftL0, ftL1, ftL2, ftL3]),
        fill: "#4E3828",
        stroke: ink,
        "stroke-width": "1.2",
        "stroke-linejoin": "round"
      });
      var footREl = svgEl("path", {
        d: polyPath([ftR0, ftR1, ftR2, ftR3]),
        fill: "#4E3828",
        stroke: ink,
        "stroke-width": "1.2",
        "stroke-linejoin": "round"
      });
      kbGroup.appendChild(footLEl);
      kbGroup.appendChild(footREl);
      if (this._themeRefs && this._themeRefs.feetEls) {
        this._themeRefs.feetEls.push(footLEl, footREl);
      }

      // 3) Chunky sculpted 3D mechanical wedge side walls with seamless rounded-corner alignment!
      // Compute tangent corner inset points so vertical side walls meet the rounded top deck with ZERO sharp pokes
      var cr = 6.2;
      var uLen = Math.hypot(UX, UY) || 1;
      var vLen = Math.hypot(VX, VY) || 1;
      var uStepX = (UX / uLen) * cr, uStepY = (UY / uLen) * cr;
      var vStepX = (VX / vLen) * cr, vStepY = (VY / vLen) * cr;

      // Left silhouette drop starts at the rounded curve midpoint of t0 -> drops to b0 -> rounds smoothly at b3
      var t0Drop = { x: t0.x + (uStepX + vStepX) * 0.28, y: t0.y + (uStepY + vStepY) * 0.28 };
      var b0Drop = { x: b0.x + (uStepX + vStepX) * 0.28, y: b0.y + (uStepY + vStepY) * 0.28 };
      var t3InL = { x: t3.x - vStepX, y: t3.y - vStepY };
      var t3InR = { x: t3.x + uStepX, y: t3.y + uStepY };
      var t3Mid = { x: t3.x + (uStepX - vStepX) * 0.25, y: t3.y + (uStepY - vStepY) * 0.25 };
      var b3InL = { x: b3.x - vStepX, y: b3.y - vStepY };
      var b3InR = { x: b3.x + uStepX, y: b3.y + uStepY };
      var b3Mid = { x: b3.x + (uStepX - vStepX) * 0.25, y: b3.y + (uStepY - vStepY) * 0.25 };
      var t2Drop = { x: t2.x + (-uStepX - vStepX) * 0.28, y: t2.y + (-uStepY - vStepY) * 0.28 };
      var b2Drop = { x: b2.x + (-uStepX - vStepX) * 0.28, y: b2.y + (-uStepY - vStepY) * 0.28 };

      var wallLeftD =
        "M" + t0Drop.x.toFixed(2) + "," + t0Drop.y.toFixed(2) +
        " L" + t3InL.x.toFixed(2) + "," + t3InL.y.toFixed(2) +
        " Q" + t3.x.toFixed(2) + "," + t3.y.toFixed(2) + " " + t3Mid.x.toFixed(2) + "," + t3Mid.y.toFixed(2) +
        " L" + b3Mid.x.toFixed(2) + "," + b3Mid.y.toFixed(2) +
        " Q" + b3.x.toFixed(2) + "," + b3.y.toFixed(2) + " " + b3InL.x.toFixed(2) + "," + b3InL.y.toFixed(2) +
        " L" + b0Drop.x.toFixed(2) + "," + b0Drop.y.toFixed(2) + " Z";

      var wallFrontD =
        "M" + t3Mid.x.toFixed(2) + "," + t3Mid.y.toFixed(2) +
        " Q" + t3.x.toFixed(2) + "," + t3.y.toFixed(2) + " " + t3InR.x.toFixed(2) + "," + t3InR.y.toFixed(2) +
        " L" + t2Drop.x.toFixed(2) + "," + t2Drop.y.toFixed(2) +
        " L" + b2Drop.x.toFixed(2) + "," + b2Drop.y.toFixed(2) +
        " L" + b3InR.x.toFixed(2) + "," + b3InR.y.toFixed(2) +
        " Q" + b3.x.toFixed(2) + "," + b3.y.toFixed(2) + " " + b3Mid.x.toFixed(2) + "," + b3Mid.y.toFixed(2) + " Z";

      kbGroup.appendChild(svgEl("path", {
        d: wallLeftD,
        fill: "url(#pote-kb-wall-left)",
        stroke: ink,
        "stroke-width": "2.15",
        "stroke-linejoin": "round"
      }));

      kbGroup.appendChild(svgEl("path", {
        d: wallFrontD,
        fill: "url(#pote-kb-wall-front)",
        stroke: ink,
        "stroke-width": "2.15",
        "stroke-linejoin": "round"
      }));

      // Machined two-piece top-case / bottom-case horizontal split seam + lower chamfer shadow
      var seamL0 = kbPt(1.5, 4.0, h0 * 0.44);
      var seamCorner = kbPt(1.2, KB_DEP - 1.2, h1 * 0.46);
      var seamR = kbPt(KB_LEN - 3.5, KB_DEP - 1.2, h1 * 0.46);
      kbGroup.appendChild(svgEl("path", {
        d: "M" + seamL0.x.toFixed(1) + "," + seamL0.y.toFixed(1) +
           " L" + seamCorner.x.toFixed(1) + "," + seamCorner.y.toFixed(1) +
           " L" + seamR.x.toFixed(1) + "," + seamR.y.toFixed(1),
        fill: "none",
        stroke: "rgba(38, 28, 20, 0.32)",
        "stroke-width": "1.0",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }));
      // Subtle specular highlight just above the machined seam
      kbGroup.appendChild(svgEl("path", {
        d: "M" + seamL0.x.toFixed(1) + "," + (seamL0.y - 1.2).toFixed(1) +
           " L" + seamCorner.x.toFixed(1) + "," + (seamCorner.y - 1.2).toFixed(1) +
           " L" + seamR.x.toFixed(1) + "," + (seamR.y - 1.2).toFixed(1),
        fill: "none",
        stroke: "rgba(255, 248, 238, 0.36)",
        "stroke-width": "0.85",
        "stroke-linecap": "round"
      }));

      // Subtle recessed USB-C port detail on the rear-left vertical wall
      var usb0 = kbPt(16, KB_DEP, h1 * 0.58);
      var usb1 = kbPt(25, KB_DEP, h1 * 0.58);
      var usb2 = kbPt(25, KB_DEP, h1 * 0.34);
      var usb3 = kbPt(16, KB_DEP, h1 * 0.34);
      kbGroup.appendChild(svgEl("path", {
        d: roundedQuadPath(usb0, usb1, usb2, usb3, 1.8),
        fill: "#3D2B1F",
        stroke: "rgba(255, 240, 220, 0.30)",
        "stroke-width": "0.75"
      }));

      // Soft warm corner highlight line along front-left vertical corner (t3Mid -> b3Mid)
      kbGroup.appendChild(svgEl("line", {
        x1: (t3Mid.x + 1.0).toFixed(1), y1: (t3Mid.y + 1.4).toFixed(1),
        x2: (b3Mid.x + 1.0).toFixed(1), y2: (b3Mid.y - 1.8).toFixed(1),
        stroke: "rgba(255, 246, 232, 0.38)",
        "stroke-width": "1.1",
        "stroke-linecap": "round"
      }));

      // 4) Top aluminum/cream bezel deck
      kbGroup.appendChild(svgEl("path", {
        d: roundedQuadPath(t0, t1, t2, t3, 7.2),
        fill: "url(#pote-kb-top)",
        stroke: ink,
        "stroke-width": "2.2",
        "stroke-linejoin": "round",
        "stroke-linecap": "round"
      }));

      // Crisp chamfer specular rims on top bezel
      var rimA = kbPt(6, 1.4, h0 + 0.1);
      var rimB = kbPt(KB_LEN - 6, 1.4, h0 + 0.1);
      var rimC = kbPt(1.5, 6, caseHAt(6) + 0.1);
      var rimD = kbPt(1.5, KB_DEP - 6, caseHAt(KB_DEP - 6) + 0.1);
      kbGroup.appendChild(svgEl("line", {
        x1: rimA.x.toFixed(2), y1: rimA.y.toFixed(2),
        x2: rimB.x.toFixed(2), y2: rimB.y.toFixed(2),
        stroke: "rgba(255, 255, 255, 0.78)",
        "stroke-width": "1.25",
        "stroke-linecap": "round"
      }));
      kbGroup.appendChild(svgEl("line", {
        x1: rimC.x.toFixed(2), y1: rimC.y.toFixed(2),
        x2: rimD.x.toFixed(2), y2: rimD.y.toFixed(2),
        stroke: "rgba(255, 255, 255, 0.60)",
        "stroke-width": "1.1",
        "stroke-linecap": "round"
      }));

      // 5) Deep recessed dark switch-plate well (定位板深槽)
      var bezelU = 5.6;
      var bezelV = 5.2;
      var pl0 = kbPt(bezelU, bezelV, caseHAt(bezelV) + 0.15);
      var pl1 = kbPt(KB_LEN - bezelU, bezelV, caseHAt(bezelV) + 0.15);
      var pl2 = kbPt(KB_LEN - bezelU, KB_DEP - bezelV, caseHAt(KB_DEP - bezelV) + 0.15);
      var pl3 = kbPt(bezelU, KB_DEP - bezelV, caseHAt(KB_DEP - bezelV) + 0.15);

      // Inner recessed bezel lip
      kbGroup.appendChild(svgEl("path", {
        d: roundedQuadPath(pl0, pl1, pl2, pl3, 4.4),
        fill: "url(#pote-kb-plate)",
        stroke: ink,
        "stroke-width": "1.35",
        "stroke-linejoin": "round"
      }));

      // Subtle inner switch-plate crevice RGB rim (only visible when rgbMode !== 'off')
      this.plateRgbRimEl = svgEl("path", {
        d: roundedQuadPath(pl0, pl1, pl2, pl3, 4.4),
        fill: "none",
        stroke: "#FFB84D",
        "stroke-width": "2.2",
        "stroke-linejoin": "round",
        opacity: "0",
        "pointer-events": "none"
      });
      kbGroup.appendChild(this.plateRgbRimEl);

      // Inner plate depth shadow lip along top-back and right walls of the recess
      var shIn0 = kbPt(bezelU + 0.8, bezelV + 0.8, caseHAt(bezelV) + 0.2);
      var shIn1 = kbPt(KB_LEN - bezelU - 0.8, bezelV + 0.8, caseHAt(bezelV) + 0.2);
      var shIn2 = kbPt(KB_LEN - bezelU - 0.8, KB_DEP - bezelV - 0.8, caseHAt(KB_DEP - bezelV) + 0.2);
      kbGroup.appendChild(svgEl("path", {
        d: "M" + shIn0.x.toFixed(1) + "," + shIn0.y.toFixed(1) +
           " L" + shIn1.x.toFixed(1) + "," + shIn1.y.toFixed(1) +
           " L" + shIn2.x.toFixed(1) + "," + shIn2.y.toFixed(1),
        fill: "none",
        stroke: "rgba(18, 12, 8, 0.55)",
        "stroke-width": "1.6",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }));

      // Inner light catch along the front-left bottom rim of the plate bezel
      var litIn0 = kbPt(bezelU + 1.5, KB_DEP - bezelV + 0.5, caseHAt(KB_DEP - bezelV) + 0.2);
      var litIn1 = kbPt(KB_LEN - bezelU - 1.5, KB_DEP - bezelV + 0.5, caseHAt(KB_DEP - bezelV) + 0.2);
      kbGroup.appendChild(svgEl("line", {
        x1: litIn0.x.toFixed(1), y1: litIn0.y.toFixed(1),
        x2: litIn1.x.toFixed(1), y2: litIn1.y.toFixed(1),
        stroke: "rgba(255, 246, 232, 0.52)",
        "stroke-width": "1.0",
        "stroke-linecap": "round"
      }));

      // 6) Compute layout & build all 61 sculpted mechanical keycaps in true back-to-front painter's order!
      var padU = 7.4;
      var padV = 6.9;
      var gapU = 1.85;
      var gapV = 2.25;
      var innerLen = KB_LEN - padU * 2;
      var innerDep = KB_DEP - padV * 2;
      var rowD = (innerDep - gapV * 4) / 5.0;

      var self = this;
      var legendMatrixPrefix = UX.toFixed(4) + "," + UY.toFixed(4) + "," + VX.toFixed(4) + "," + VY.toFixed(4) + ",";

      for (var r = 0; r < KEY_ROWS.length; r++) {
        var row = KEY_ROWS[r];
        var v0 = padV + r * (rowD + gapV);
        var v1 = v0 + rowD;
        var totalGapU = gapU * (row.length - 1);
        var unitW = (innerLen - totalGapU) / 15.0;

        // Precompute u positions left-to-right, then append right-to-left (c desc) for exact 3D occlusion!
        var rowSpecs = [];
        var uCur = padU;
        for (var c = 0; c < row.length; c++) {
          var kw = row[c].w * unitW;
          rowSpecs.push({ spec: row[c], col: c, u0: uCur, kw: kw });
          uCur += kw + gapU;
        }

        for (var idx = rowSpecs.length - 1; idx >= 0; idx--) {
          var item = rowSpecs[idx];
          var spec = item.spec;
          var u0 = item.u0;
          var u1 = u0 + item.kw;
          var keyTone = spec.tone || "alpha";
          var pal = KEYCAP_PALETTES[keyTone] || KEYCAP_PALETTES.alpha;

          var zBaseFront = caseHAt(v0) + 0.35;
          var zBaseRear = caseHAt(v1) + 0.35;
          var zTopFront = zBaseFront + CAP_HEIGHT;
          var zTopRear = zBaseRear + CAP_HEIGHT;

          // Base footprint on dark switch plate
          var kb0 = kbPt(u0, v0, zBaseFront);
          var kb1 = kbPt(u1, v0, zBaseFront);
          var kb2 = kbPt(u1, v1, zBaseRear);
          var kb3 = kbPt(u0, v1, zBaseRear);

          // Sculpted trapezoidal top surface (OEM/SA tapered crown!)
          var insetU = Math.min(1.42, item.kw * 0.14);
          var insetVTop = 1.20;
          var insetVBot = 1.55;
          var kt0 = kbPt(u0 + insetU, v0 + insetVTop, zTopFront);
          var kt1 = kbPt(u1 - insetU, v0 + insetVTop, zTopFront);
          var kt2 = kbPt(u1 - insetU, v1 - insetVBot, zTopRear);
          var kt3 = kbPt(u0 + insetU, v1 - insetVBot, zTopRear);

          var centerTop = {
            x: (kt0.x + kt1.x + kt2.x + kt3.x) * 0.25,
            y: (kt0.y + kt1.y + kt2.y + kt3.y) * 0.25
          };

          var kGroup = svgEl("g", {
            class: "svg-keycap",
            "data-code": spec.code,
            style: "cursor:pointer"
          });

          // Warm amber / RGB switch backlight halo in the recessed switch-plate crevice (pure vector, zero blur filter!)
          var gl0 = kbPt(u0 - 2.15, v0 - 2.25, zBaseFront - 0.05);
          var gl1 = kbPt(u1 + 2.15, v0 - 2.25, zBaseFront - 0.05);
          var gl2 = kbPt(u1 + 2.15, v1 + 2.25, zBaseRear - 0.05);
          var gl3 = kbPt(u0 - 2.15, v1 + 2.25, zBaseRear - 0.05);
          var glowEl = svgEl("path", {
            d: roundedQuadPath(gl0, gl1, gl2, gl3, 3.0),
            fill: "url(#pote-key-glow-grad)",
            stroke: "none",
            "stroke-width": "1.3",
            opacity: "0",
            "pointer-events": "none"
          });

          // Base plate-seat shadow footprint
          var baseFootEl = svgEl("path", {
            d: roundedQuadPath(kb0, kb1, kb2, kb3, 2.0),
            fill: "#261B14",
            stroke: "none"
          });

          // Sculpted LEFT trapezoidal wall (kb0 -> kb3 -> kt3 -> kt0)
          var wallLeftEl = svgEl("path", {
            d: polyPath([kb0, kb3, kt3, kt0]),
            fill: pal.leftWall,
            stroke: ink,
            "stroke-width": "0.70",
            "stroke-linejoin": "round"
          });

          // Sculpted FRONT trapezoidal wall (kb3 -> kb2 -> kt2 -> kt3)
          var wallFrontEl = svgEl("path", {
            d: polyPath([kb3, kb2, kt2, kt3]),
            fill: pal.frontWall,
            stroke: ink,
            "stroke-width": "0.70",
            "stroke-linejoin": "round"
          });

          // Movable top crown group (translates vertically down by CAP_TRAVEL on press!)
          var capMoveGroup = svgEl("g");
          var topEl = svgEl("path", {
            d: roundedQuadPath(kt0, kt1, kt2, kt3, 1.85),
            fill: pal.top,
            stroke: ink,
            "stroke-width": "0.78",
            "stroke-linejoin": "round"
          });
          capMoveGroup.appendChild(topEl);

          // Subtle sculpted top-dish specular edge highlight
          var hiA = kbPt(u0 + insetU + 0.75, v0 + insetVTop + 0.42, zTopFront + 0.08);
          var hiB = kbPt(u1 - insetU - 0.75, v0 + insetVTop + 0.42, zTopFront + 0.08);
          var hiEl = svgEl("line", {
            x1: hiA.x.toFixed(2), y1: hiA.y.toFixed(2),
            x2: hiB.x.toFixed(2), y2: hiB.y.toFixed(2),
            stroke: pal.hi,
            "stroke-width": "0.78",
            "stroke-linecap": "round"
          });
          capMoveGroup.appendChild(hiEl);

          // Tactile homing bars on F and J
          if (spec.code === "KeyF" || spec.code === "KeyJ") {
            var hA = kbPt(u0 + item.kw * 0.30, v1 - insetVBot - 1.35, zTopRear + 0.1);
            var hB = kbPt(u0 + item.kw * 0.70, v1 - insetVBot - 1.35, zTopRear + 0.1);
            capMoveGroup.appendChild(svgEl("line", {
              x1: hA.x.toFixed(2), y1: hA.y.toFixed(2),
              x2: hB.x.toFixed(2), y2: hB.y.toFixed(2),
              stroke: "rgba(42, 30, 20, 0.56)",
              "stroke-width": "0.90",
              "stroke-linecap": "round"
            }));
          }

          // Crisp perspective-aligned keycap legend on top surface
          var capText = spec.capText || spec.label;
          var fontSize = computeLegendFontSize(capText, spec.w);
          var legendEl = svgEl("text", {
            x: "0",
            y: "0.25",
            "text-anchor": "middle",
            "dominant-baseline": "central",
            fill: pal.legend,
            "font-family": "-apple-system, BlinkMacSystemFont, 'SF Pro Rounded', 'SF Pro Text', sans-serif",
            "font-weight": "800",
            "font-size": fontSize.toFixed(2),
            "letter-spacing": capText === "SPACE" ? "0.75" : "-0.06",
            transform: "matrix(" + legendMatrixPrefix + centerTop.x.toFixed(2) + "," + centerTop.y.toFixed(2) + ")",
            "pointer-events": "none"
          });
          legendEl.textContent = capText;
          capMoveGroup.appendChild(legendEl);

          kGroup.appendChild(glowEl);
          kGroup.appendChild(baseFootEl);
          kGroup.appendChild(wallLeftEl);
          kGroup.appendChild(wallFrontEl);
          kGroup.appendChild(capMoveGroup);
          kbGroup.appendChild(kGroup);

          var keyObj = {
            id: spec.code,
            code: spec.code,
            label: spec.label,
            hand: spec.hand,
            row: r,
            col: item.col,
            u0: u0,
            v0: v0,
            uNorm: (u0 + item.kw * 0.5) / KB_LEN,
            vNorm: (v0 + rowD * 0.5) / KB_DEP,
            tone: keyTone,
            w: item.kw,
            d: rowD,
            cx: centerTop.x,
            cy: centerTop.y,
            press: 0,
            held: false,
            pal: pal,
            kb0: kb0,
            kb2: kb2,
            kb3: kb3,
            kt0: kt0,
            kt2: kt2,
            kt3: kt3,
            glowEl: glowEl,
            wallLeftEl: wallLeftEl,
            wallFrontEl: wallFrontEl,
            topEl: topEl,
            hiEl: hiEl,
            legendEl: legendEl,
            capMoveGroup: capMoveGroup
          };

          if (spec.code === "Space") {
            var spL = kbPt(u0 + item.kw * 0.30, v0 + rowD * 0.5, (zTopFront + zTopRear) * 0.5);
            var spR = kbPt(u0 + item.kw * 0.70, v0 + rowD * 0.5, (zTopFront + zTopRear) * 0.5);
            keyObj.leftCx = spL.x;
            keyObj.leftCy = spL.y;
            keyObj.rightCx = spR.x;
            keyObj.rightCy = spR.y;
          }

          (function (ko) {
            kGroup.addEventListener("mousedown", function (ev) {
              ev.stopPropagation();
              if (self.onKeyClick) self.onKeyClick(ko);
            });
          })(keyObj);

          this.keys.push(keyObj);
          this.keyByCode[spec.code] = keyObj;
        }
      }

      parent.appendChild(kbGroup);
    }

    _buildMouseSvg(parent) {
      var ink = "#3B261A";
      var self = this;

      // Exact 3D semi-ellipsoid silhouette sampling (run once at startup, zero per-frame cost!)
      // Up-right unit normal perpendicular to mouse long axis (+37.98 deg)
      var nUpX = MOUSE_EVY;
      var nUpY = -MOUSE_EVX;
      var N_SLICES = 28;
      var upperHorizonPts = [];
      var lowerRimPts = [];
      var baseFootPts = [];
      var skirtBasePts = [];

      for (var i = 0; i <= N_SLICES; i++) {
        var theta = (i / N_SLICES) * Math.PI;
        var s = -Math.cos(theta); // -1 (palm butt) -> +1 (front nose), dense at curved ends!

        // Upper-right dome horizon: point maximizing projection along nUp
        var bestPt = null;
        var bestProj = -1e9;
        var stepsW = (i === 0 || i === N_SLICES) ? 1 : 48;
        for (var j = 0; j <= stepsW; j++) {
          var wf = stepsW === 1 ? 0 : (-1.0 + (2.0 * j) / stepsW);
          var pt = mouseSurfPt(s, wf, 0);
          var proj = pt.x * nUpX + pt.y * nUpY;
          if (proj > bestProj) {
            bestProj = proj;
            bestPt = pt;
          }
        }
        upperHorizonPts.push(bestPt);

        // Lower-left camera-facing shell edge (wFrac = -1)
        var rimPt = mouseSurfPt(s, -1.0, 0);
        lowerRimPts.push(rimPt);

        // Tucked-in base plate contour on desk (z = 0.0, tucked inward 83% in width, 95% in length)
        var sBase = s * 0.95;
        var wBase = mousePlanW(s) * 0.83;
        baseFootPts.push(mousePt3(sBase, -wBase, -0.4));
        skirtBasePts.push(mousePt3(sBase, -wBase, 1.3));
      }

      // Two gentle Laplacian smoothing passes on upper dome horizon (eliminates rear inflection bump!)
      for (var sm = 0; sm < 2; sm++) {
        var nextHor = [upperHorizonPts[0]];
        for (var hi = 1; hi < upperHorizonPts.length - 1; hi++) {
          var hp0 = upperHorizonPts[hi - 1];
          var hp1 = upperHorizonPts[hi];
          var hp2 = upperHorizonPts[hi + 1];
          nextHor.push({
            x: hp0.x * 0.22 + hp1.x * 0.56 + hp2.x * 0.22,
            y: hp0.y * 0.22 + hp1.y * 0.56 + hp2.y * 0.22
          });
        }
        nextHor.push(upperHorizonPts[upperHorizonPts.length - 1]);
        upperHorizonPts = nextHor;
      }

      // Close base footprint around upper-right side too
      var baseFullPts = baseFootPts.slice();
      for (var bi = N_SLICES - 1; bi >= 1; bi--) {
        var bTheta = (bi / N_SLICES) * Math.PI;
        var bs = -Math.cos(bTheta);
        baseFullPts.push(mousePt3(bs * 0.96, mousePlanW(bs) * 0.88, 0.2));
      }

      // Main 3D semi-ellipsoid shell silhouette: upper dome horizon (rear->nose) + lower-left rim (nose->rear)
      var shellPts = upperHorizonPts.slice();
      for (var li = N_SLICES - 1; li >= 1; li--) {
        shellPts.push(lowerRimPts[li]);
      }
      var shellPathD = smoothClosedPath(shellPts);
      if (this.mouseShellClipPathEl) {
        this.mouseShellClipPathEl.setAttribute("d", shellPathD);
      }

      // Tucked-in shaded side skirt along camera-facing lower-left & front flank
      var skirtPts = [];
      for (var ki = 1; ki <= N_SLICES; ki++) {
        skirtPts.push(lowerRimPts[ki]);
      }
      for (var kj = N_SLICES; kj >= 1; kj--) {
        skirtPts.push(skirtBasePts[kj]);
      }
      var skirtPathD = smoothClosedPath(skirtPts);

      // Build 3D curved T-seam & diving center split line
      var tSeamPts = [];
      for (var ti = 0; ti <= 14; ti++) {
        var tw = -1.0 + (2.0 * ti) / 14;
        tSeamPts.push(mouseSurfPt(mouseSeamS(tw), tw, 0));
      }
      var tSeamD = smoothOpenPath(tSeamPts);

      var centerSeamPts = [];
      var sSeam0 = mouseSeamS(0);
      for (var ci = 0; ci <= 14; ci++) {
        var cs = sSeam0 + ((0.995 - sSeam0) * ci) / 14;
        centerSeamPts.push(mouseSurfPt(cs, 0, 0));
      }
      var centerSeamD = smoothOpenPath(centerSeamPts);

      // LMB button plate (camera-facing near-keyboard side, wFrac <= 0, s >= mouseSeamS)
      var lmbPts = [];
      for (var l1 = 0; l1 <= 8; l1++) {
        var lw = -(l1 / 8);
        lmbPts.push(mouseSurfPt(mouseSeamS(lw), lw, 0));
      }
      for (var l2 = 0; l2 <= N_SLICES; l2++) {
        var ls = -Math.cos((l2 / N_SLICES) * Math.PI);
        if (ls > mouseSeamS(-1.0) + 0.01) {
          lmbPts.push(lowerRimPts[l2]);
        }
      }
      for (var l3 = centerSeamPts.length - 1; l3 >= 0; l3--) {
        lmbPts.push(centerSeamPts[l3]);
      }
      var lmbPlateD = smoothClosedPath(lmbPts);

      // RMB button plate (outer side, wFrac >= 0, s >= mouseSeamS)
      var rmbPts = centerSeamPts.slice();
      for (var r1 = N_SLICES - 1; r1 >= 0; r1--) {
        var rs = -Math.cos((r1 / N_SLICES) * Math.PI);
        if (rs >= mouseSeamS(1.0) - 0.02) {
          rmbPts.push(upperHorizonPts[r1]);
        }
      }
      for (var r2 = 8; r2 >= 1; r2--) {
        var rw = r2 / 8;
        rmbPts.push(mouseSurfPt(mouseSeamS(rw), rw, 0));
      }
      var rmbPlateD = smoothClosedPath(rmbPts);

      // Curved 3D spine specular highlight ribbon sweeping from plump palm crest forward
      var specUpper = [];
      var specLower = [];
      for (var sp = 0; sp <= 10; sp++) {
        var frac = sp / 10;
        var ss = -0.66 + frac * 0.78;
        var wMid = 0.24 - frac * 0.08;
        var halfBand = (0.14 + 0.11 * Math.sin(frac * Math.PI)) * (1.0 - frac * 0.28);
        specUpper.push(mouseSurfPt(ss, Math.min(0.85, wMid + halfBand), 0.1));
        specLower.push(mouseSurfPt(ss, Math.max(-0.4, wMid - halfBand), 0.1));
      }
      var specPoly = specUpper.concat(specLower.reverse());
      var specPathD = smoothClosedPath(specPoly);

      // Secondary palm-dome crown specular glint
      var glintPts = [];
      for (var gi = 0; gi < 12; gi++) {
        var ga = (gi / 12) * Math.PI * 2;
        glintPts.push(mouseSurfPt(-0.34 + Math.cos(ga) * 0.18, 0.24 + Math.sin(ga) * 0.16, 0.2));
      }
      var glintD = smoothClosedPath(glintPts);

      // Lower-left curvature shadow band inside shell (enhances semi-ellipsoid roundness!)
      var shadePts = [];
      for (var sh1 = 2; sh1 <= N_SLICES - 1; sh1++) {
        var shs = -Math.cos((sh1 / N_SLICES) * Math.PI);
        shadePts.push(mouseSurfPt(shs, -0.42, 0));
      }
      for (var sh2 = N_SLICES - 1; sh2 >= 2; sh2--) {
        shadePts.push(lowerRimPts[sh2]);
      }
      var domeShadeD = smoothClosedPath(shadePts);

      // Subtle warm highlight along upper-right rim
      var rimHiPts = [];
      for (var rh = 3; rh <= N_SLICES - 4; rh++) {
        var rhp = upperHorizonPts[rh];
        rimHiPts.push({ x: rhp.x - nUpX * 1.6, y: rhp.y - nUpY * 1.6 });
      }
      var rimHiD = smoothOpenPath(rimHiPts);

      // 3D Recessed scroll wheel trough & arched caramel-bronze knurled scroll wheel
      var wellPts = [];
      var wheelOuterPts = [];
      var wheelS0 = 0.23;
      var wheelS1 = 0.59;
      var wellHW = 0.165;
      var whHW = 0.125;
      for (var wi = 0; wi < 16; wi++) {
        var wa = (wi / 16) * Math.PI * 2;
        var ws = (wheelS0 + wheelS1) * 0.5 + Math.cos(wa) * (wheelS1 - wheelS0) * 0.5;
        var ww = Math.sin(wa) * wellHW;
        wellPts.push(mouseSurfPt(ws, ww, -0.25));
      }
      for (var wi2 = 0; wi2 < 16; wi2++) {
        var wa2 = (wi2 / 16) * Math.PI * 2;
        var c2 = Math.cos(wa2);
        var s2 = Math.sin(wa2);
        var ws2 = (wheelS0 + wheelS1) * 0.5 + c2 * (wheelS1 - wheelS0) * 0.44;
        var ww2 = s2 * whHW;
        // Arched cylinder protrusion peaking at middle of wheel!
        var archLift = Math.max(0, 1.0 - c2 * c2) * 2.1 + 0.35;
        wheelOuterPts.push(mouseSurfPt(ws2, ww2, archLift));
      }

      // 4 tactile rubberized wheel tread ridges curving across the wheel
      var treadPaths = [];
      var treadFracs = [0.22, 0.40, 0.58, 0.76];
      for (var tr = 0; tr < treadFracs.length; tr++) {
        var ts = wheelS0 + (wheelS1 - wheelS0) * treadFracs[tr];
        var arcT = Math.sin(treadFracs[tr] * Math.PI);
        var tLift = arcT * 2.15 + 0.35;
        var tpL = mouseSurfPt(ts, -whHW * 0.84, tLift - 0.35);
        var tpM = mouseSurfPt(ts, 0, tLift + 0.30);
        var tpR = mouseSurfPt(ts, whHW * 0.84, tLift - 0.35);
        treadPaths.push(
          "M" + tpL.x.toFixed(2) + "," + tpL.y.toFixed(2) +
          " Q" + tpM.x.toFixed(2) + "," + tpM.y.toFixed(2) +
          " " + tpR.x.toFixed(2) + "," + tpR.y.toFixed(2)
        );
      }
      var wheelHiA = mouseSurfPt(wheelS0 + 0.06, 0.03, 1.65);
      var wheelHiB = mouseSurfPt(wheelS1 - 0.08, 0.03, 1.45);
      var dpiPt = mouseSurfPt(-0.02, 0, 0.15);

      this.mouseGroup = svgEl("g", {
        id: "svg-mouse",
        transform: "translate(" + MOUSE_CX + "," + MOUSE_CY + ")",
        style: "cursor:pointer"
      });

      // Soft radial feathered hover/click glow aura (zero blur filter!)
      this.mouseAuraEl = svgEl("ellipse", {
        cx: 0, cy: -3.5, rx: 36.0, ry: 22.0,
        transform: "rotate(" + MOUSE_ROT_DEG.toFixed(1) + " 0 -3.5)",
        fill: "url(#pote-mouse-aura)",
        opacity: "0"
      });
      this.mouseGroup.appendChild(this.mouseAuraEl);

      // 1) Dark espresso PTFE-skate bottom chassis rim seated on desk
      this.mouseGroup.appendChild(svgEl("path", {
        d: smoothClosedPath(baseFullPts),
        fill: "#4B3527",
        stroke: ink,
        "stroke-width": "1.65",
        "stroke-linejoin": "round"
      }));

      // 2) Tucked-in warm-gray/taupe shaded side skirt (clearly visible 3D undercut thickness band!)
      this.mouseGroup.appendChild(svgEl("path", {
        d: skirtPathD,
        fill: "url(#pote-mouse-skirt)",
        stroke: ink,
        "stroke-width": "1.15",
        "stroke-linejoin": "round"
      }));

      // Crisp dark-espresso bottom edge where skirt meets desk skate chassis
      var aoSkirtPts = skirtBasePts.slice(2, N_SLICES - 1);
      this.mouseGroup.appendChild(svgEl("path", {
        d: smoothOpenPath(aoSkirtPts),
        fill: "none",
        stroke: ink,
        "stroke-width": "1.35",
        "stroke-linecap": "round"
      }));

      // 3) Main 3D Semi-Ellipsoid Cream-White Upper Dome Shell
      this.mouseTopGroup = svgEl("g", { id: "svg-mouse-shell" });
      this.mouseBodyEl = svgEl("path", {
        d: shellPathD,
        fill: "url(#pote-mouse-top)",
        stroke: "none"
      });
      this.mouseTopGroup.appendChild(this.mouseBodyEl);

      // Interior dome shading, specular highlight & independent clickable button plates clipped strictly to shell
      var shellClipGroup = svgEl("g", { "clip-path": "url(#pote-mouse-shell-clip)" });

      // Lower-left curvature shading sculpting the plump semi-ellipsoid flank
      shellClipGroup.appendChild(svgEl("path", {
        d: domeShadeD,
        fill: "url(#pote-mouse-dome-shade)",
        stroke: "none"
      }));

      // Sleek curved specular band along upper palm dome spine
      shellClipGroup.appendChild(svgEl("path", {
        d: specPathD,
        fill: "url(#pote-mouse-spec)",
        stroke: "none"
      }));
      shellClipGroup.appendChild(svgEl("path", {
        d: glintD,
        fill: "rgba(255, 255, 255, 0.85)",
        stroke: "none"
      }));

      // Subtle bounce highlight along upper-right contour rim
      shellClipGroup.appendChild(svgEl("path", {
        d: rimHiD,
        fill: "none",
        stroke: "rgba(255, 255, 255, 0.72)",
        "stroke-width": "1.45",
        "stroke-linecap": "round"
      }));

      // Independent LMB (keyboard-side) click shell + warm amber press feedback
      this.mouseLeftPlateGroup = svgEl("g", { id: "svg-mouse-lmb" });
      this.mouseLeftPlateBaseEl = svgEl("path", {
        d: lmbPlateD,
        fill: "rgba(246, 234, 218, 0.20)",
        stroke: "none"
      });
      this.mouseLeftBtnEl = svgEl("path", {
        d: lmbPlateD,
        fill: "#F9B94E",
        opacity: "0"
      });
      this.mouseLeftPlateGroup.appendChild(this.mouseLeftPlateBaseEl);
      this.mouseLeftPlateGroup.appendChild(this.mouseLeftBtnEl);
      shellClipGroup.appendChild(this.mouseLeftPlateGroup);

      // Independent RMB (outer-side) click shell + warm amber press feedback
      this.mouseRightPlateGroup = svgEl("g", { id: "svg-mouse-rmb" });
      this.mouseRightPlateBaseEl = svgEl("path", {
        d: rmbPlateD,
        fill: "rgba(255, 252, 246, 0.14)",
        stroke: "none"
      });
      this.mouseRightBtnEl = svgEl("path", {
        d: rmbPlateD,
        fill: "#F9B94E",
        opacity: "0"
      });
      this.mouseRightPlateGroup.appendChild(this.mouseRightPlateBaseEl);
      this.mouseRightPlateGroup.appendChild(this.mouseRightBtnEl);
      shellClipGroup.appendChild(this.mouseRightPlateGroup);

      this.mouseTopGroup.appendChild(shellClipGroup);

      // 4) Crisp 3D-curved T-seam + diving L/R button divider + subtle rear bevel highlight
      this.mouseTopGroup.appendChild(svgEl("path", {
        d: tSeamD,
        fill: "none",
        stroke: "rgba(255, 255, 255, 0.68)",
        "stroke-width": "1.6",
        "stroke-linecap": "round",
        transform: "translate(-0.7, -0.8)"
      }));
      this.mouseTopGroup.appendChild(svgEl("path", {
        d: tSeamD,
        fill: "none",
        stroke: ink,
        "stroke-width": "1.35",
        "stroke-linecap": "round"
      }));
      this.mouseTopGroup.appendChild(svgEl("path", {
        d: centerSeamD,
        fill: "none",
        stroke: ink,
        "stroke-width": "1.35",
        "stroke-linecap": "round"
      }));

      // 5) Recessed dark espresso scroll-wheel trough + arched knurled caramel scroll wheel
      this.mouseTopGroup.appendChild(svgEl("path", {
        d: smoothClosedPath(wellPts),
        fill: "#3B261A",
        stroke: "#261810",
        "stroke-width": "0.8"
      }));

      this.mouseWheelEl = svgEl("g", { id: "svg-mouse-wheel" });
      this.mouseWheelEl.appendChild(svgEl("path", {
        d: smoothClosedPath(wheelOuterPts),
        fill: "url(#pote-mouse-wheel)",
        stroke: ink,
        "stroke-width": "1.25",
        "stroke-linejoin": "round"
      }));
      this.mouseWheelEl.appendChild(svgEl("path", {
        d: treadPaths.join(" "),
        fill: "none",
        stroke: "rgba(59, 38, 26, 0.68)",
        "stroke-width": "0.95",
        "stroke-linecap": "round"
      }));
      this.mouseWheelEl.appendChild(svgEl("line", {
        x1: wheelHiA.x.toFixed(2), y1: wheelHiA.y.toFixed(2),
        x2: wheelHiB.x.toFixed(2), y2: wheelHiB.y.toFixed(2),
        stroke: "rgba(255, 251, 240, 0.74)",
        "stroke-width": "0.95",
        "stroke-linecap": "round"
      }));
      this.mouseTopGroup.appendChild(this.mouseWheelEl);

      // Subtle warm-amber DPI / power dot behind the T-seam
      this.mouseTopGroup.appendChild(svgEl("circle", {
        cx: dpiPt.x.toFixed(2), cy: dpiPt.y.toFixed(2), r: "1.05",
        fill: "#D89A56",
        opacity: "0.78"
      }));

      // 6) Crisp warm hand-drawn outer outline (#3B261A) on upper horizon + clean thinner shell/skirt split crease!
      this.mouseTopGroup.appendChild(svgEl("path", {
        d: smoothOpenPath(upperHorizonPts),
        fill: "none",
        stroke: ink,
        "stroke-width": "2.0",
        "stroke-linejoin": "round",
        "stroke-linecap": "round"
      }));
      this.mouseTopGroup.appendChild(svgEl("path", {
        d: smoothOpenPath(lowerRimPts),
        fill: "none",
        stroke: ink,
        "stroke-width": "1.35",
        "stroke-linejoin": "round",
        "stroke-linecap": "round"
      }));

      // Subtle inner-edge bevel highlight just above the lower-left shell/skirt crease
      var skirtCreaseHi = lowerRimPts.slice(3, N_SLICES - 2).map(function (p) {
        return { x: p.x + nUpX * 1.1, y: p.y + nUpY * 1.1 };
      });
      this.mouseTopGroup.appendChild(svgEl("path", {
        d: smoothOpenPath(skirtCreaseHi),
        fill: "none",
        stroke: "rgba(255, 250, 242, 0.45)",
        "stroke-width": "0.95",
        "stroke-linecap": "round"
      }));

      this.mouseGroup.appendChild(this.mouseTopGroup);

      // Cache geometric telemetry for automated inspection
      var perpW = 2.0 * MOUSE_HALF_W * Math.abs(MOUSE_EUX * MOUSE_EVY - MOUSE_EUY * MOUSE_EVX);
      this._mouseGeomInfo = {
        lengthPx: Math.round(MOUSE_HALF_L * 2 * 100) / 100,
        widthPx: Math.round(perpW * 100) / 100,
        aspectRatio: Math.round(((MOUSE_HALF_L * 2) / perpW) * 1000) / 1000,
        axisAngleDeg: Math.round(MOUSE_ROT_DEG * 100) / 100,
        kbRightEdgeDeg: Math.round(((Math.atan2(VY, VX) * 180) / Math.PI) * 100) / 100
      };

      this.mouseGroup.addEventListener("mousedown", function (ev) {
        ev.stopPropagation();
        var btn = ev.button === 2 ? "right" : ev.button === 1 ? "middle" : "left";
        if (self.onMouseClick) self.onMouseClick(btn);
      });
      this.mouseGroup.addEventListener("contextmenu", function (ev) {
        ev.preventDefault();
      });

      parent.appendChild(this.mouseGroup);
    }

    _buildBubblePool() {
      if (!this.bubblesSvg) return;
      var svg = this.bubblesSvg;
      svg.setAttribute("viewBox", "0 0 " + STAGE_W + " " + STAGE_H);
      svg.innerHTML = "";

      var defs = svgEl("defs");

      function addFaceGrad(id, topColor, botColor) {
        var g = svgEl("linearGradient", { id: id, x1: "0%", y1: "0%", x2: "0%", y2: "100%" });
        g.appendChild(svgEl("stop", { offset: "0%", "stop-color": topColor }));
        g.appendChild(svgEl("stop", { offset: "100%", "stop-color": botColor }));
        defs.appendChild(g);
      }
      addFaceGrad("pote-bub-face-alpha", "#FFFDF8", "#F5ECE0");
      addFaceGrad("pote-bub-face-accent", "#FDE0B6", "#F2B66E");
      addFaceGrad("pote-bub-face-mod", "#F5E9D8", "#E6D2B7");
      addFaceGrad("pote-bub-face-mouse", "#FEEBD5", "#F6D4B1");

      // Pure static radial-gradient bubble ground shadow (zero live feDropShadow overhead!)
      var bubShadowGrad = svgEl("radialGradient", { id: "pote-bub-shadow-grad", cx: "50%", cy: "50%", r: "50%" });
      bubShadowGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#23160C", "stop-opacity": "0.24" }));
      bubShadowGrad.appendChild(svgEl("stop", { offset: "62%", "stop-color": "#23160C", "stop-opacity": "0.10" }));
      bubShadowGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#23160C", "stop-opacity": "0" }));
      defs.appendChild(bubShadowGrad);
      svg.appendChild(defs);

      this.bubbleLayer = svgEl("g", { id: "layer-keycap-bubbles", "pointer-events": "none" });
      svg.appendChild(this.bubbleLayer);

      this.bubblePool = [];
      for (var i = 0; i < BUBBLE_POOL_SIZE; i++) {
        var g = svgEl("g", { opacity: "0", style: "display:none" });

        var shadow = svgEl("ellipse", {
          cx: 0, cy: 10.8, rx: 14.5, ry: 5.2,
          fill: "url(#pote-bub-shadow-grad)"
        });
        var skirt = svgEl("rect", {
          x: -13, y: -8.0, width: 26, height: 22.5, rx: 6.2,
          fill: "#C9A57C", stroke: "#2C1E14", "stroke-width": "1.55"
        });
        var face = svgEl("rect", {
          x: -13, y: -11.4, width: 26, height: 22.2, rx: 5.6,
          fill: "url(#pote-bub-face-alpha)", stroke: "#2C1E14", "stroke-width": "1.55"
        });
        var hi = svgEl("line", {
          x1: -8.0, y1: -9.3, x2: 8.0, y2: -9.3,
          stroke: "rgba(255, 255, 255, 0.94)", "stroke-width": "1.25", "stroke-linecap": "round"
        });
        // Cute mini mouse icon (only shown for mouse click bubbles: highlights LMB/RMB/MMB!)
        var mouseIcon = svgEl("g", { style: "display:none" });
        var mBody = svgEl("rect", {
          x: -5.2, y: -6.4, width: 10.4, height: 12.8, rx: 5.0,
          fill: "#FFFDF9", stroke: "#2C1E14", "stroke-width": "1.25"
        });
        var mLeft = svgEl("path", {
          d: "M-5.0,-1.2 L-5.0,-2.0 A4.8,4.6 0 0,1 0,-6.2 L0,-1.2 Z",
          fill: "#F08A3C", opacity: "0"
        });
        var mRight = svgEl("path", {
          d: "M0,-6.2 A4.8,4.6 0 0,1 5.0,-2.0 L5.0,-1.2 L0,-1.2 Z",
          fill: "#F08A3C", opacity: "0"
        });
        var mSplit = svgEl("path", {
          d: "M-4.8,-1.2 L4.8,-1.2 M0,-6.1 L0,-1.2",
          fill: "none", stroke: "#2C1E14", "stroke-width": "1.0"
        });
        var mWheel = svgEl("rect", {
          x: -1.1, y: -4.8, width: 2.2, height: 3.1, rx: 1.0,
          fill: "#4A3424"
        });
        mouseIcon.appendChild(mBody);
        mouseIcon.appendChild(mLeft);
        mouseIcon.appendChild(mRight);
        mouseIcon.appendChild(mSplit);
        mouseIcon.appendChild(mWheel);

        var text = svgEl("text", {
          x: "0", y: "0.2",
          "text-anchor": "middle",
          "dominant-baseline": "central",
          fill: "#241911",
          "font-family": "-apple-system, BlinkMacSystemFont, 'SF Pro Rounded', 'SF Pro Text', sans-serif",
          "font-weight": "800",
          "letter-spacing": "-0.02em",
          "font-size": "11.8"
        });

        g.appendChild(shadow);
        g.appendChild(skirt);
        g.appendChild(face);
        g.appendChild(hi);
        g.appendChild(mouseIcon);
        g.appendChild(text);
        this.bubbleLayer.appendChild(g);

        this.bubblePool.push({
          active: false,
          g: g,
          shadow: shadow,
          skirt: skirt,
          face: face,
          hi: hi,
          mouseIcon: mouseIcon,
          mLeft: mLeft,
          mRight: mRight,
          mWheel: mWheel,
          text: text,
          w: 26,
          h: 22.2,
          x: 0, y: 0, vx: 0, vy: 0, rot: 0,
          age: 0, lifetime: 0.88
        });
      }
    }

    spawnKeycapBubble(x, y, label, tone, meta) {
      if (!this.bubblePool.length) return;
      var isMouse = tone === "mouse";
      if (isMouse ? !this.mouseClickBubbles : !this.showBubbles) return;
      var now = performance.now();
      if (now - this.lastBubbleSpawnMs < 380) {
        this.cascadeIdx = (this.cascadeIdx + 1) % CASCADE_OFFSETS.length;
      } else {
        this.cascadeIdx = 0;
      }
      this.lastBubbleSpawnMs = now;

      var slot = this.bubblePool[this.bubbleCursor];
      this.bubbleCursor = (this.bubbleCursor + 1) % this.bubblePool.length;
      this.bubbleLayer.appendChild(slot.g);

      var textStr = String(label || "•").slice(0, 6);
      var len = textStr.length;
      var fontSize = isMouse ? 9.6 : (len <= 1 ? 12.2 : len === 2 ? 10.8 : len === 3 ? 9.8 : 9.2);
      var w = isMouse ? 48 : Math.max(26, len <= 1 ? 26 : len === 2 ? 32 : len * 7.2 + 13);
      var h = 22.2;
      var hw = w * 0.5;
      var hh = h * 0.5;

      var style = BUBBLE_STYLES[tone] || BUBBLE_STYLES.alpha;

      slot.w = w;
      slot.h = h;

      if (slot.shadow) {
        setAttr(slot.shadow, "rx", (hw + 2.0).toFixed(1));
        setAttr(slot.shadow, "cy", (hh + 3.2).toFixed(1));
      }
      setAttr(slot.skirt, "x", (-hw).toFixed(1));
      slot.skirt.setAttribute("y", (-hh + 3.4).toFixed(1));
      slot.skirt.setAttribute("width", w.toFixed(1));
      slot.skirt.setAttribute("height", h.toFixed(1));
      slot.skirt.setAttribute("fill", style.skirt);
      slot.skirt.setAttribute("stroke", style.stroke);

      slot.face.setAttribute("x", (-hw).toFixed(1));
      slot.face.setAttribute("y", (-hh).toFixed(1));
      slot.face.setAttribute("width", w.toFixed(1));
      slot.face.setAttribute("height", h.toFixed(1));
      slot.face.setAttribute("fill", style.faceGrad);
      slot.face.setAttribute("stroke", style.stroke);

      slot.hi.setAttribute("x1", (-hw + 4.8).toFixed(1));
      slot.hi.setAttribute("x2", (hw - 4.8).toFixed(1));
      slot.hi.setAttribute("y1", (-hh + 2.1).toFixed(1));
      slot.hi.setAttribute("y2", (-hh + 2.1).toFixed(1));
      slot.hi.setAttribute("stroke", style.hi);

      if (slot.mouseIcon) {
        if (isMouse) {
          var btn = (meta && meta.mouseBtn) || (textStr === "RMB" ? "right" : textStr === "MMB" ? "middle" : "left");
          slot.mouseIcon.style.display = "";
          slot.mouseIcon.setAttribute("transform", "translate(" + (-hw + 11.0).toFixed(1) + ", -0.2)");
          slot.mLeft.setAttribute("opacity", btn === "left" ? "0.95" : "0");
          slot.mRight.setAttribute("opacity", btn === "right" ? "0.95" : "0");
          slot.mWheel.setAttribute("fill", btn === "middle" ? "#F08A3C" : "#4A3424");
          slot.text.setAttribute("x", "6.2");
        } else {
          slot.mouseIcon.style.display = "none";
          slot.text.setAttribute("x", "0");
        }
      }

      slot.text.setAttribute("font-size", fontSize.toFixed(1));
      slot.text.setAttribute("fill", style.text);
      slot.text.setAttribute("y", "0.2");
      slot.text.textContent = textStr;

      var spread = CASCADE_OFFSETS[this.cascadeIdx];
      var jitterX = isMouse ? 0 : (Math.random() - 0.5) * 4.5;
      var originX = this.horizontalFlip ? (STAGE_W - x) : x;
      var dirMul = this.horizontalFlip ? -1 : 1;
      var sx, sy;

      if (isMouse) {
        // Distinct non-overlapping fan lanes for LMB / MMB / RMB (kept clear of right viewport wall!)
        var mBtn = (meta && meta.mouseBtn) || (textStr === "RMB" ? "right" : textStr === "MMB" ? "middle" : "left");
        var laneDx = mBtn === "left" ? -34 : mBtn === "right" ? 20 : -6;
        var laneDy = mBtn === "middle" ? -42 : mBtn === "right" ? -26 : -14;
        sx = originX + laneDx * dirMul;
        sy = y + laneDy;
      } else {
        sx = originX + spread * 0.48 * dirMul + jitterX;
        sy = y - 26 - (this.cascadeIdx % 3) * 6;
      }

      var minX = hw + 14;
      var maxX = STAGE_W - hw - 14;
      if (sx < minX) sx = minX;
      if (sx > maxX) sx = maxX;

      // Six-pass width-aware anti-overlap repulsion (pushes away from edge walls cleanly so LMB/RMB/MMB never stack!)
      for (var pass = 0; pass < 6; pass++) {
        for (var i = 0; i < this.bubblePool.length; i++) {
          var other = this.bubblePool[i];
          if (!other.active || other === slot) continue;
          var minDx = (w + other.w) * 0.5 + (isMouse ? 8.5 : 5.5);
          var minDy = isMouse ? 28.0 : 26.0;
          var ddx = sx - other.x;
          var ddy = sy - other.y;
          if (Math.abs(ddx) < minDx && Math.abs(ddy) < minDy) {
            var overlapX = minDx - Math.abs(ddx);
            var overlapY = minDy - Math.abs(ddy);
            if (overlapY <= overlapX * 0.85 || sx >= maxX - 6 || sx <= minX + 6) {
              // Resolve vertically upward when horizontally tight or near stage wall
              sy -= overlapY + 2.0;
            } else {
              var dirX = ddx === 0 ? (sx > STAGE_W * 0.65 ? -1 : 1) : (ddx > 0 ? 1 : -1);
              sx += dirX * (overlapX * 0.68 + 2.0);
              sy -= overlapY * 0.35;
            }
            if (sx < minX) sx = minX;
            if (sx > maxX) sx = maxX;
          }
        }
      }

      if (sy < 30) sy = 30;

      slot.active = true;
      slot.age = 0;
      slot.lifetime = 0.86 + Math.random() * 0.12;
      slot.x = sx;
      slot.y = sy;
      slot.vx = isMouse
        ? ((mBtn === "left" ? -14 : mBtn === "right" ? 10 : -2) * dirMul)
        : (spread * 0.88 * dirMul + (Math.random() - 0.5) * 8);
      slot.vy = isMouse ? -74 : (-78 - Math.random() * 14);
      slot.rot = isMouse
        ? ((mBtn === "left" ? -2.2 : mBtn === "right" ? 2.2 : 0) * dirMul)
        : Math.max(-5.2, Math.min(5.2, spread * 0.12 * dirMul + (Math.random() - 0.5) * 2.8));
      slot.g.style.display = "";
      setAttr(slot.g, "opacity", "1");
    }

    clearBubbles() {
      for (var i = 0; i < this.bubblePool.length; i++) {
        var b = this.bubblePool[i];
        b.active = false;
        b.g.style.display = "none";
        setAttr(b.g, "opacity", "0");
      }
    }

    resolveKey(rawCode) {
      var code = normalizeCode(rawCode);
      if (!code) return null;
      if (this.keyByCode[code]) {
        return { key: this.keyByCode[code], label: this.keyByCode[code].label };
      }
      var alias = CODE_ALIASES[code];
      if (alias && this.keyByCode[alias.target]) {
        return { key: this.keyByCode[alias.target], label: alias.label };
      }
      return null;
    }

    getKeyCoord(rawCode, pawHint) {
      var res = this.resolveKey(rawCode);
      if (!res) return null;
      var k = res.key;
      if (k.code === "Space") {
        if (pawHint === "left") return { x: k.leftCx, y: k.leftCy, key: k, label: res.label };
        if (pawHint === "right") return { x: k.rightCx, y: k.rightCy, key: k, label: res.label };
      }
      return { x: k.cx, y: k.cy, key: k, label: res.label };
    }

    setMouseBaseOffset(ox, oy) {
      this.mouseBaseOffsetX = Number.isFinite(Number(ox)) ? Number(ox) : 0;
      this.mouseBaseOffsetY = Number.isFinite(Number(oy)) ? Number(oy) : 0;
    }

    getMouseGeomInfo() {
      return this._mouseGeomInfo || null;
    }

    getMouseTarget(button, out) {
      // Exact 3D semi-ellipsoid surface anchor for right paw (LMB = keyboard side, RMB = outer side)
      var pt;
      if (button === "left") {
        pt = mouseSurfPt(0.46, -0.35, -1.6);
      } else if (button === "right") {
        pt = mouseSurfPt(0.46, 0.35, -1.6);
      } else if (button === "middle") {
        pt = mouseSurfPt(0.40, 0.0, 0.4);
      } else {
        pt = mouseSurfPt(0.08, -0.04, -1.8);
      }
      var tx = MOUSE_CX + this.mouseBaseOffsetX + this.mouseOffsetX + pt.x;
      var ty = MOUSE_CY + this.mouseBaseOffsetY + this.mouseOffsetY + pt.y;
      if (out) {
        out.x = tx;
        out.y = ty;
        return out;
      }
      return { x: tx, y: ty };
    }

    getAllKeyCoords() {
      var map = {};
      for (var i = 0; i < this.keys.length; i++) {
        var k = this.keys[i];
        map[k.code] = {
          cx: Math.round(k.cx * 10) / 10,
          cy: Math.round(k.cy * 10) / 10,
          hand: k.hand,
          label: k.label
        };
      }
      return map;
    }

    setVisible(flag) {
      this.visible = !!flag;
      this.periphGroup.style.display = this.visible ? "" : "none";
      this._syncShadowDisplay();
    }

    setShadowVisible(flag) {
      this.showShadow = !!flag;
      this._syncShadowDisplay();
    }

    _syncShadowDisplay() {
      if (this.shadowGroup) {
        this.shadowGroup.style.display = this.showShadow ? "" : "none";
      }
      if (this.kbShadowEl) {
        this.kbShadowEl.style.display = (this.showShadow && this.visible) ? "" : "none";
      }
      if (this.mouseShadowEl) {
        this.mouseShadowEl.style.display = (this.showShadow && this.visible) ? "" : "none";
      }
    }

    setHorizontalFlip(flag) {
      this.horizontalFlip = !!flag;
    }

    setShowBubbles(flag) {
      this.showBubbles = !!flag;
      this._syncBubbleLayerDisplay();
    }

    setMouseClickBubbles(flag) {
      this.mouseClickBubbles = !!flag;
      this._syncBubbleLayerDisplay();
    }

    _syncBubbleLayerDisplay() {
      var anyOn = this.showBubbles || this.mouseClickBubbles;
      if (this.bubblesSvg) {
        this.bubblesSvg.style.display = anyOn ? "" : "none";
      }
      if (!anyOn) {
        this.clearBubbles();
      }
    }

    setKbTheme(themeId) {
      var themes = global.PotePup && global.PotePup.KB_THEMES;
      if (!themes) return this.kbTheme;
      var theme = themes[themeId] || themes.cream;
      this.kbTheme = theme.id;

      function applyStops(gradEl, colors) {
        if (!gradEl || !colors || !colors.length) return;
        var stops = gradEl.children;
        for (var i = 0; i < stops.length; i++) {
          var col = colors[Math.min(i, colors.length - 1)];
          stops[i].setAttribute("stop-color", col);
        }
      }

      var refs = this._themeRefs || {};
      applyStops(refs.kbTopGrad, theme.caseTop);
      applyStops(refs.kbWallLeftGrad, theme.caseWallLeft);
      applyStops(refs.kbWallFrontGrad, theme.caseWallFront);
      applyStops(refs.kbPlateGrad, theme.plate);
      applyStops(refs.mouseTopGrad, theme.mouseTop);
      applyStops(refs.mouseSkirtGrad, theme.mouseSkirt);
      applyStops(refs.wheelGrad, theme.mouseWheel);

      if (refs.feetEls) {
        for (var fi = 0; fi < refs.feetEls.length; fi++) {
          refs.feetEls[fi].setAttribute("fill", theme.feet);
        }
      }
      if (this.mouseLeftBtnEl) this.mouseLeftBtnEl.setAttribute("fill", theme.mouseClickTint);
      if (this.mouseRightBtnEl) this.mouseRightBtnEl.setAttribute("fill", theme.mouseClickTint);

      for (var ki = 0; ki < this.keys.length; ki++) {
        var k = this.keys[ki];
        var nextPal = theme.keycaps[k.tone] || theme.keycaps.alpha;
        k.pal = nextPal;
        k._lastQ = -1; // Force clean re-paint on next render
        setAttr(k.topEl, "fill", nextPal.top);
        setAttr(k.wallLeftEl, "fill", nextPal.leftWall);
        setAttr(k.wallFrontEl, "fill", nextPal.frontWall);
        setAttr(k.legendEl, "fill", nextPal.legend);
        if (k.hiEl) setAttr(k.hiEl, "stroke", nextPal.hi);
      }
      return this.kbTheme;
    }

    setRgbMode(mode) {
      var norm = global.PotePup && global.PotePup.normalizeRgbMode;
      var m = norm ? norm(mode) : ((mode === "breathing" || mode === "breathe") ? "breathing" : mode === "rainbow" ? "rainbow" : "off");
      if (this.rgbMode !== m) {
        this.rgbMode = m;
        if (m === "off") {
          if (this.plateRgbRimEl) setAttr(this.plateRgbRimEl, "opacity", "0");
          for (var i = 0; i < this.keys.length; i++) {
            var k = this.keys[i];
            setAttr(k.glowEl, "fill", "url(#pote-key-glow-grad)");
            setAttr(k.glowEl, "stroke", "none");
            if ((k._lastQ || 0) <= 0) {
              setAttr(k.glowEl, "opacity", "0");
            }
          }
        }
      }
      return this.rgbMode;
    }

    triggerKey(hand, rawCode, opts) {
      var res = this.resolveKey(rawCode);
      var target = res ? res.key : null;
      var bubbleLabel = (opts && opts.label) ? String(opts.label) : (res ? res.label : null);

      if (!target) {
        var pool = this.keys.filter(function (k) {
          return hand === "space" ? k.hand === "space" : k.hand === hand;
        });
        if (pool.length) {
          target = pool[Math.floor(Math.random() * pool.length)];
          if (!bubbleLabel) bubbleLabel = target.label;
        }
      }
      if (target) {
        target.press = 1.0;
        if (opts && opts.hold) target.held = true;
        var bx = target.cx;
        var by = target.cy;
        if (target.code === "Space" && opts && opts.paw === "left") {
          bx = target.leftCx;
          by = target.leftCy;
        } else if (target.code === "Space" && opts && opts.paw === "right") {
          bx = target.rightCx;
          by = target.rightCy;
        }
        if ((!opts || opts.spawnBubble !== false) && this.showBubbles) {
          var normRaw = normalizeCode(rawCode);
          var tone = "alpha";
          if (ACCENT_KEY_CODES.has(target.code) || ACCENT_KEY_CODES.has(normRaw)) {
            tone = "accent";
          } else if (MOD_KEY_CODES.has(target.code) || MOD_KEY_CODES.has(normRaw)) {
            tone = "mod";
          }
          this.spawnKeycapBubble(bx, by, bubbleLabel || target.label, tone);
        }
        return target;
      }
      return null;
    }

    releaseKey(rawCode) {
      var res = this.resolveKey(rawCode);
      if (res && res.key) {
        res.key.held = false;
      }
    }

    triggerMouseDown(button, opts) {
      var btn = button === "right" ? "right" : button === "middle" ? "middle" : "left";
      if (btn === "right") {
        this.mouseRightGlow = 1.0;
        this.mouseRightHeld = true;
      } else if (btn === "middle") {
        this.mouseMiddleGlow = 1.0;
      } else {
        this.mouseLeftGlow = 1.0;
        this.mouseLeftHeld = true;
      }
      if ((!opts || opts.spawnBubble !== false) && this.mouseClickBubbles) {
        var pt = this.getMouseTarget(btn);
        var label = btn === "right" ? "RMB" : btn === "middle" ? "MMB" : "LMB";
        this.spawnKeycapBubble(pt.x, pt.y - 6, label, "mouse", { mouseBtn: btn });
      }
    }

    triggerMouseUp(button) {
      var btn = button === "right" ? "right" : button === "middle" ? "middle" : "left";
      if (btn === "right") {
        this.mouseRightHeld = false;
      } else if (btn === "left") {
        this.mouseLeftHeld = false;
      }
    }

    getActiveBubbleCount() {
      var n = 0;
      for (var i = 0; i < this.bubblePool.length; i++) {
        if (this.bubblePool[i].active) n++;
      }
      return n;
    }

    hasActiveVisuals() {
      if (this.rgbMode !== "off" && this.visible) return true;
      if (this.getActiveBubbleCount() > 0) return true;
      if (this.mouseLeftGlow > 0.01 || this.mouseRightGlow > 0.01 || this.mouseMiddleGlow > 0.01) return true;
      for (var i = 0; i < this.keys.length; i++) {
        if (this.keys[i].press > 0.01 || this.keys[i].held) return true;
      }
      return false;
    }

    update(dt, state) {
      if (this.rgbMode !== "off" && this.visible) {
        this.rgbTime += dt;
      }
      // Snappy mechanical switch spring rebound synced with agile paw speed
      var decay = Math.exp(-dt * 11.2);
      for (var i = 0; i < this.keys.length; i++) {
        var k = this.keys[i];
        if (k.held) {
          k.press = Math.max(k.press, 0.88);
        } else if (k.press > 0) {
          k.press *= decay;
          if (k.press < 0.008) k.press = 0;
        }
      }

      var mouseDecay = Math.exp(-dt * 10.5);
      if (this.mouseLeftHeld) {
        this.mouseLeftGlow = Math.max(this.mouseLeftGlow, 0.88);
      } else if (this.mouseLeftGlow > 0) {
        this.mouseLeftGlow *= mouseDecay;
        if (this.mouseLeftGlow < 0.008) this.mouseLeftGlow = 0;
      }

      if (this.mouseRightHeld) {
        this.mouseRightGlow = Math.max(this.mouseRightGlow, 0.88);
      } else if (this.mouseRightGlow > 0) {
        this.mouseRightGlow *= mouseDecay;
        if (this.mouseRightGlow < 0.008) this.mouseRightGlow = 0;
      }

      if (this.mouseMiddleGlow > 0) {
        this.mouseMiddleGlow *= mouseDecay;
        if (this.mouseMiddleGlow < 0.008) this.mouseMiddleGlow = 0;
      }

      this.mouseActive = state.rightHandMode === "mouse";
      this.mouseOffsetX = state.mouseNudgeX || 0;
      this.mouseOffsetY = state.mouseNudgeY || 0;

      for (var j = 0; j < this.bubblePool.length; j++) {
        var b = this.bubblePool[j];
        if (!b.active) continue;
        b.age += dt;
        if (b.age >= b.lifetime) {
          b.active = false;
          b.g.style.display = "none";
          setAttr(b.g, "opacity", "0");
          continue;
        }
        b.vx *= Math.exp(-dt * 2.8);
        b.vy *= Math.exp(-dt * 1.35);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        var halfW = (b.w || 26) * 0.5 + 14;
        if (b.x < halfW) { b.x = halfW; b.vx = Math.abs(b.vx) * 0.3; }
        if (b.x > STAGE_W - halfW) { b.x = STAGE_W - halfW; b.vx = -Math.abs(b.vx) * 0.3; }
        if (b.y < 24) { b.y = 24; b.vy *= 0.25; }
      }
    }

    render(state) {
      if (this.visible) {
        var rgbMode = this.rgbMode;
        var computeRgb = rgbMode !== "off" && global.PotePup && global.PotePup.computeKeyRgbGlow;
        var themeObj = computeRgb && global.PotePup.KB_THEMES ? global.PotePup.KB_THEMES[this.kbTheme] : null;
        var rgbOut = this._rgbOut;

        for (var i = 0; i < this.keys.length; i++) {
          var k = this.keys[i];
          var p = k.press;
          var q = p > 0.02 ? Math.max(1, Math.round(p * 8)) / 8 : 0;
          if (q !== (k._lastQ || 0)) {
            k._lastQ = q;
            var pal = k.pal;

            if (q > 0) {
              var dy = q * CAP_TRAVEL;
              setAttr(k.capMoveGroup, "transform", "translate(0," + dy.toFixed(2) + ")");
              // Compress trapezoidal side walls down into the switch plate well (zero object/array GC!)
              setAttr(
                k.wallLeftEl,
                "d",
                quadPath4(k.kb0.x, k.kb0.y, k.kb3.x, k.kb3.y, k.kt3.x, k.kt3.y + dy, k.kt0.x, k.kt0.y + dy)
              );
              setAttr(
                k.wallFrontEl,
                "d",
                quadPath4(k.kb3.x, k.kb3.y, k.kb2.x, k.kb2.y, k.kt2.x, k.kt2.y + dy, k.kt3.x, k.kt3.y + dy)
              );

              setAttr(k.topEl, "fill", lerpHex(pal.top, pal.topLit, Math.min(q * 1.05, 1)));
              setAttr(k.wallLeftEl, "fill", lerpHex(pal.leftWall, pal.wallLit, q * 0.72));
              setAttr(k.wallFrontEl, "fill", lerpHex(pal.frontWall, pal.wallLit, q * 0.85));
              setAttr(k.legendEl, "fill", q > 0.45 ? pal.legendLit : pal.legend);
              if (!computeRgb) {
                setAttr(k.glowEl, "fill", "url(#pote-key-glow-grad)");
                setAttr(k.glowEl, "opacity", Math.min(0.95, q * 1.02).toFixed(3));
              }
            } else {
              setAttr(k.capMoveGroup, "transform", "");
              setAttr(
                k.wallLeftEl,
                "d",
                quadPath4(k.kb0.x, k.kb0.y, k.kb3.x, k.kb3.y, k.kt3.x, k.kt3.y, k.kt0.x, k.kt0.y)
              );
              setAttr(
                k.wallFrontEl,
                "d",
                quadPath4(k.kb3.x, k.kb3.y, k.kb2.x, k.kb2.y, k.kt2.x, k.kt2.y, k.kt3.x, k.kt3.y)
              );
              setAttr(k.topEl, "fill", pal.top);
              setAttr(k.wallLeftEl, "fill", pal.leftWall);
              setAttr(k.wallFrontEl, "fill", pal.frontWall);
              setAttr(k.legendEl, "fill", pal.legend);
              if (!computeRgb) {
                setAttr(k.glowEl, "opacity", "0");
              }
            }
            k._wasLit = q > 0;
          }

          if (computeRgb) {
            computeRgb(rgbMode, themeObj, k.uNorm, k.vNorm, this.rgbTime, q, rgbOut);
            var rgbCol = rgbOut.color || "url(#pote-key-glow-grad)";
            setAttr(k.glowEl, "fill", rgbCol);
            setAttr(k.glowEl, "stroke", rgbOut.color || "none");
            setAttr(k.glowEl, "opacity", rgbOut.opacity.toFixed(3));
          }
        }

        if (this.plateRgbRimEl && computeRgb) {
          computeRgb(rgbMode, themeObj, 0.5, 0.5, this.rgbTime, 0, rgbOut);
          setAttr(this.plateRgbRimEl, "stroke", rgbOut.color || "#FFB84D");
          setAttr(this.plateRgbRimEl, "opacity", (rgbOut.opacity * 0.55).toFixed(3));
        }

        var gl = this.mouseLeftGlow;
        var gr = this.mouseRightGlow;
        var gm = this.mouseMiddleGlow;
        var gMax = Math.max(gl, gr, gm);
        // Grounded rubber-skate micro-compression on click (button plate itself depresses independently!)
        var clickSink = gMax * 0.55;

        var mx = (MOUSE_CX + this.mouseBaseOffsetX + this.mouseOffsetX).toFixed(2);
        var my = (MOUSE_CY + this.mouseBaseOffsetY + this.mouseOffsetY + clickSink).toFixed(2);
        setAttr(this.mouseGroup, "transform", "translate(" + mx + "," + my + ")");

        var sx = (MOUSE_CX + 1.2 + this.mouseBaseOffsetX + this.mouseOffsetX).toFixed(2);
        var sy = (MOUSE_CY + 3.2 + this.mouseBaseOffsetY + this.mouseOffsetY).toFixed(2);
        setAttr(this.mouseShadowEl, "cx", sx);
        setAttr(this.mouseShadowEl, "cy", sy);
        setAttr(this.mouseShadowEl, "transform", "rotate(" + MOUSE_ROT_DEG.toFixed(1) + " " + sx + " " + sy + ")");

        setAttr(this.mouseLeftBtnEl, "opacity", (gl * 0.68).toFixed(3));
        setAttr(this.mouseLeftPlateGroup, "transform", gl > 0.01 ? "translate(0," + (gl * 1.65).toFixed(2) + ")" : "");
        setAttr(this.mouseRightBtnEl, "opacity", (gr * 0.68).toFixed(3));
        setAttr(this.mouseRightPlateGroup, "transform", gr > 0.01 ? "translate(0," + (gr * 1.65).toFixed(2) + ")" : "");
        setAttr(this.mouseWheelEl, "transform", gm > 0.01 ? "translate(0," + (gm * 1.35).toFixed(2) + ")" : "");

        var auraOp = Math.max(gMax * 0.65, this.mouseActive ? 0.24 : 0);
        setAttr(this.mouseAuraEl, "opacity", auraOp.toFixed(3));
      }

      if (this.showBubbles || this.mouseClickBubbles) {
        for (var j = 0; j < this.bubblePool.length; j++) {
          var b = this.bubblePool[j];
          if (!b.active) continue;
          var prog = b.age / b.lifetime;
          var scale;
          if (b.age < 0.08) {
            var t1 = b.age / 0.08;
            scale = 0.68 + 0.44 * Math.sin(t1 * Math.PI * 0.62);
          } else if (b.age < 0.17) {
            var t2 = (b.age - 0.08) / 0.09;
            scale = 1.12 - 0.12 * (1 - Math.pow(1 - t2, 2));
          } else {
            var tailT = Math.max(0, (prog - 0.68) / 0.32);
            scale = 1.0 - tailT * tailT * 0.08;
          }
          var alpha;
          if (prog < 0.64) {
            alpha = 1.0;
          } else {
            var fadeT = Math.min(1, (prog - 0.64) / 0.36);
            alpha = (1.0 - fadeT) * (1.0 - fadeT);
          }

          setAttr(b.g, "opacity", alpha.toFixed(3));
          setAttr(
            b.g,
            "transform",
            "translate(" + b.x.toFixed(1) + "," + b.y.toFixed(1) + ") rotate(" + b.rot.toFixed(2) + ") scale(" + scale.toFixed(3) + ")"
          );
        }
      }
    }
  }

  PetPeripherals.KB_OX = KB_OX;
  PetPeripherals.KB_OY = KB_OY;
  PetPeripherals.KB_LEN = KB_LEN;
  PetPeripherals.KB_DEP = KB_DEP;
  PetPeripherals.MOUSE_CX = MOUSE_CX;
  PetPeripherals.MOUSE_CY = MOUSE_CY;

  global.PotePup = global.PotePup || {};
  global.PotePup.PetPeripherals = PetPeripherals;
})(window);
