import Foundation

/// Built-in minimal transparent HTML/JS fallback renderer aligned with frozen Spec v1.0:
/// - Sends `{ type: 'ready', version: '1.0', breeds: [...] }` via `window.webkit.messageHandlers.potepup`
/// - Displays relative eye-centered `[-1.0, +1.0]` gaze coordinates on a crosshair radar
/// - Displays `'left' | 'right' | 'middle'` mouse button clicks & live keyboard bridge echo
/// - Displays breed, click-through/Option-drag mode, options (`showBubbles`, `idleAutoPant`, `showPeripherals`, `paused`), and Accessibility status
enum FallbackRendererHTML {
    static let html: String = """
    <!DOCTYPE html>
    <html lang="zh-CN">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>PotePup Fallback Host</title>
      <style>
        :root {
          --accent: #F4CCA1;
          --accent-strong: #E2AE7B;
          --accent-soft: rgba(244, 204, 161, 0.22);
          --bg: rgba(30, 27, 23, 0.82);
          --border: rgba(251, 230, 202, 0.24);
          --ink: #FAF5EC;
          --muted: rgba(250, 245, 236, 0.72);
        }
        * { box-sizing: border-box; user-select: none; -webkit-user-select: none; }
        html, body {
          margin: 0;
          padding: 0;
          width: 100%;
          height: 100%;
          overflow: hidden;
          background: transparent !important;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
          color: var(--ink);
        }
        .stage {
          width: 100%;
          height: 100%;
          padding: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .stage.arena-active {
          position: fixed;
          width: 540px;
          height: 472px;
          margin: 0;
        }
        .frisbee-disc {
          position: fixed;
          width: 34px;
          height: 16px;
          border-radius: 999px;
          background: radial-gradient(circle at 35% 35%, #FFFDF8, var(--accent) 70%, var(--accent-strong));
          border: 1.5px solid rgba(30, 27, 23, 0.45);
          box-shadow: 0 6px 14px rgba(0, 0, 0, 0.28);
          pointer-events: none;
          opacity: 0;
          transform: translate3d(-50%, -50%, 0);
          z-index: 20;
        }
        .frisbee-disc.grabbing {
          opacity: 1;
          transition: none;
        }
        .frisbee-disc.active {
          opacity: 1;
          transition: left 480ms cubic-bezier(0.22, 0.85, 0.32, 1), top 480ms cubic-bezier(0.22, 0.85, 0.32, 1), opacity 140ms ease;
        }
        .desk-frisbee-btn {
          cursor: grab;
          border-color: rgba(244, 204, 161, 0.55);
          color: var(--accent);
        }
        .desk-frisbee-btn:active {
          cursor: grabbing;
        }
        .card {
          width: 100%;
          height: 100%;
          border-radius: 20px;
          background: var(--bg);
          border: 1.5px solid var(--border);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          padding: 12px 14px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          position: relative;
        }
        .header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .brand {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .avatar {
          width: 34px;
          height: 34px;
          border-radius: 11px;
          background: var(--accent-soft);
          border: 1px solid var(--accent);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--accent);
          flex-shrink: 0;
        }
        .title-wrap { min-width: 0; }
        .title {
          font-size: 13px;
          font-weight: 700;
          line-height: 1.2;
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .breed-pill {
          font-size: 10px;
          font-weight: 700;
          padding: 1px 7px;
          border-radius: 99px;
          background: var(--accent);
          color: #1E1B17;
        }
        .sub {
          font-size: 10px;
          color: var(--muted);
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .badges {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          margin-top: 7px;
        }
        .badge {
          font-size: 10px;
          padding: 3px 7px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.09);
          border: 1px solid rgba(255, 255, 255, 0.14);
          color: var(--ink);
          line-height: 1.2;
        }
        .badge.ok { border-color: rgba(74, 222, 128, 0.55); color: #BBF7D0; }
        .badge.warn {
          border-color: rgba(251, 191, 36, 0.65);
          color: #FDE68A;
          cursor: pointer;
        }
        .badge.lock { border-color: rgba(147, 197, 253, 0.55); color: #BFDBFE; }
        .telemetry {
          display: grid;
          grid-template-columns: 1fr auto;
          gap: 10px;
          align-items: center;
          margin-top: 8px;
          padding: 9px 10px;
          border-radius: 13px;
          background: rgba(0, 0, 0, 0.28);
          border: 1px solid rgba(255, 255, 255, 0.08);
        }
        .key-line {
          font-size: 11px;
          color: var(--muted);
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .keycap {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 24px;
          height: 22px;
          padding: 0 7px;
          border-radius: 6px;
          background: var(--accent);
          color: #1E1B17;
          font-size: 11px;
          font-weight: 700;
        }
        .keycap.idle {
          background: rgba(255, 255, 255, 0.12);
          color: var(--muted);
          font-weight: 500;
        }
        .gaze-pad {
          width: 48px;
          height: 40px;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.16);
          position: relative;
          overflow: hidden;
          flex-shrink: 0;
        }
        .gaze-pad::before, .gaze-pad::after {
          content: "";
          position: absolute;
          background: rgba(255, 255, 255, 0.12);
        }
        .gaze-pad::before { left: 50%; top: 0; width: 1px; height: 100%; }
        .gaze-pad::after { top: 50%; left: 0; height: 1px; width: 100%; }
        .gaze-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--accent);
          position: absolute;
          left: 50%;
          top: 50%;
          transform: translate(-50%, -50%);
        }
        .footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 10px;
          color: var(--muted);
          margin-top: 7px;
        }
        .btns { display: flex; gap: 4px; }
        .mbtn {
          padding: 2px 6px;
          border-radius: 5px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.12);
          font-size: 9px;
          letter-spacing: 0.2px;
        }
        .mbtn.down {
          background: var(--accent);
          color: #1E1B17;
          border-color: var(--accent);
          font-weight: 700;
        }
        .bubble {
          position: absolute;
          top: 8px;
          right: 12px;
          padding: 3px 9px;
          border-radius: 999px;
          background: var(--accent);
          color: #1E1B17;
          font-size: 11px;
          font-weight: 700;
          opacity: 0;
          transform: translateY(4px);
          transition: opacity 120ms ease, transform 120ms ease;
          pointer-events: none;
        }
        .bubble.show { opacity: 1; transform: translateY(0); }
      </style>
    </head>
    <body>
      <div id="frisbeeDisc" class="frisbee-disc" aria-hidden="true"></div>
      <div class="stage">
        <div class="card">
          <div id="keyBubble" class="bubble"></div>
          <div>
            <div class="header">
              <div class="brand">
                <div class="avatar" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <circle cx="8" cy="8.5" r="2.2" fill="currentColor"/>
                    <circle cx="16" cy="8.5" r="2.2" fill="currentColor"/>
                    <circle cx="5.2" cy="12.5" r="1.8" fill="currentColor"/>
                    <circle cx="18.8" cy="12.5" r="1.8" fill="currentColor"/>
                    <path d="M12 11c-2.6 0-4.6 1.8-4.6 4 0 1.7 1.3 2.8 3 2.8.8 0 1.2-.2 1.6-.2s.8.2 1.6.2c1.7 0 3-1.1 3-2.8 0-2.2-2-4-4.6-4Z" fill="currentColor"/>
                  </svg>
                </div>
                <div class="title-wrap">
                  <div class="title">
                    <span>PotePup</span>
                    <span id="breedPill" class="breed-pill">金毛 · golden</span>
                  </div>
                  <div id="subLine" class="sub">Native Fallback · Spec v1.0 Ready</div>
                </div>
              </div>
            </div>
            <div class="badges">
              <span id="dragBadge" class="badge">可拖拽</span>
              <span id="permBadge" class="badge warn" title="点击打开辅助功能设置">权限：检测中</span>
              <span id="optBadge" class="badge">气泡:开 · 键鼠:开</span>
              <span id="desk-frisbee-hit" class="badge desk-frisbee-btn" title="按住全屏甩出飞盘">🥏 抓盘甩出</span>
            </div>
          </div>

          <div class="telemetry">
            <div class="key-line">
              <span>按键</span>
              <span id="activeKeys" class="keycap idle">等待输入</span>
            </div>
            <div class="gaze-pad" title="相对视野中心 [-1, +1]">
              <div id="gazeDot" class="gaze-dot"></div>
            </div>
          </div>

          <div class="footer">
            <span id="mouseCoords">Gaze: +0.00, +0.00</span>
            <div class="btns">
              <span id="btn-left" class="mbtn">left</span>
              <span id="btn-middle" class="mbtn">middle</span>
              <span id="btn-right" class="mbtn">right</span>
            </div>
          </div>
        </div>
      </div>

      <script>
        (function () {
          const BREEDS = {
            golden:       { name: "金毛",       accent: "#F4CCA1", soft: "rgba(244,204,161,0.22)" },
            samoyed:      { name: "萨摩耶",     accent: "#FFFDF9", soft: "rgba(255,253,249,0.18)" },
            husky:        { name: "哈士奇",     accent: "#9FD8FF", soft: "rgba(159,216,255,0.22)" },
            malamute:     { name: "阿拉斯加",   accent: "#D5B8A0", soft: "rgba(213,184,160,0.22)" },
            jack_russell: { name: "杰克罗素梗", accent: "#E9B98A", soft: "rgba(233,185,138,0.22)" },
            shepherd:     { name: "德牧",       accent: "#C87E3D", soft: "rgba(200,126,61,0.22)" }
          };

          const state = {
            breed: "golden",
            showBubbles: true,
            scale: 1.0,
            clickThrough: false,
            optionDragActive: false,
            idleAutoPant: true,
            showPeripherals: true,
            reducedMotion: false,
            paused: false,
            musicPlaying: false,
            accessibilityGranted: false,
            pressed: new Map(),
            bubbleTimer: null,
            arena: {
              active: false,
              arenaWidth: 540,
              arenaHeight: 472,
              deskX: 270,
              deskY: 236,
              visualRatio: 1.0
            },
            frisbee: {
              phase: "IDLE",
              grabbing: false,
              active: false,
              mode: "auto",
              targetX: 0,
              targetY: 0,
              throws: 0,
              grabStartX: 0,
              grabStartY: 0,
              lastClientX: 0,
              lastClientY: 0,
              lastMoveMs: 0,
              vx: 0,
              vy: 0,
              returnTimer: null,
              finishTimer: null
            }
          };

          const stageEl = document.querySelector(".stage");
          const frisbeeDiscEl = document.getElementById("frisbeeDisc");
          const deskFrisbeeHitEl = document.getElementById("desk-frisbee-hit");

          const breedPill = document.getElementById("breedPill");
          const subLine = document.getElementById("subLine");
          const dragBadge = document.getElementById("dragBadge");
          const permBadge = document.getElementById("permBadge");
          const optBadge = document.getElementById("optBadge");
          const activeKeysEl = document.getElementById("activeKeys");
          const gazeDot = document.getElementById("gazeDot");
          const mouseCoords = document.getElementById("mouseCoords");
          const keyBubble = document.getElementById("keyBubble");

          function normalizeButton(btn) {
            if (btn === "left" || btn === 0) return "left";
            if (btn === "right" || btn === 2) return "right";
            if (btn === "middle" || btn === 1) return "middle";
            return null;
          }

          function applyBreed(breedId) {
            const info = BREEDS[breedId] || BREEDS.golden;
            state.breed = BREEDS[breedId] ? breedId : "golden";
            document.documentElement.style.setProperty("--accent", info.accent);
            document.documentElement.style.setProperty("--accent-soft", info.soft);
            breedPill.textContent = info.name + " · " + state.breed;
          }

          function renderKeys() {
            if (state.pressed.size === 0) {
              activeKeysEl.className = "keycap idle";
              activeKeysEl.textContent = "等待输入";
              return;
            }
            activeKeysEl.className = "keycap";
            activeKeysEl.textContent = Array.from(state.pressed.values()).slice(-4).join(" + ");
          }

          function showBubble(text) {
            if (!state.showBubbles) return;
            keyBubble.textContent = text;
            keyBubble.classList.add("show");
            clearTimeout(state.bubbleTimer);
            state.bubbleTimer = setTimeout(function () {
              keyBubble.classList.remove("show");
            }, 680);
          }

          function renderHostState() {
            if (state.clickThrough) {
              dragBadge.className = "badge lock";
              dragBadge.textContent = state.optionDragActive ? "⌥ 临时可拖拽" : "穿透锁定 (按住 ⌥ 拖拽)";
            } else {
              dragBadge.className = "badge";
              dragBadge.textContent = "可自由拖拽";
            }

            if (state.accessibilityGranted) {
              permBadge.className = "badge ok";
              permBadge.textContent = "全局键鼠：已授权";
            } else {
              permBadge.className = "badge warn";
              permBadge.textContent = "权限：未授权 · 点击设置";
            }

            const flags = [
              "气泡:" + (state.showBubbles ? "开" : "关"),
              "哈气:" + (state.idleAutoPant ? "开" : "关"),
              "键鼠:" + (state.showPeripherals ? "开" : "关"),
              "耳机:" + (state.musicPlaying ? "开" : "关")
            ];
            optBadge.textContent = flags.join(" · ");

            const modeLabel = state.paused ? "已暂停 (0 FPS)" : (state.reducedMotion ? "低功耗待机" : "活跃 120Hz");
            subLine.textContent = "Fallback · " + Math.round(state.scale * 100) + "% · " + modeLabel;
          }

          permBadge.addEventListener("click", function () {
            const type = state.accessibilityGranted ? "recheckPermissions" : "openAccessibilitySettings";
            window.webkit?.messageHandlers?.potepup?.postMessage({ type: type });
          });

          function startFallbackGrab(clientX, clientY) {
            if (state.frisbee.grabbing || state.frisbee.active) return;
            clearTimeout(state.frisbee.returnTimer);
            clearTimeout(state.frisbee.finishTimer);
            state.frisbee.grabbing = true;
            state.frisbee.active = false;
            state.frisbee.phase = "GRABBING";
            state.frisbee.grabStartX = clientX;
            state.frisbee.grabStartY = clientY;
            state.frisbee.lastClientX = clientX;
            state.frisbee.lastClientY = clientY;
            state.frisbee.lastMoveMs = performance.now();
            state.frisbee.vx = 0;
            state.frisbee.vy = 0;
            if (frisbeeDiscEl) {
              frisbeeDiscEl.classList.remove("active");
              frisbeeDiscEl.classList.add("grabbing");
              frisbeeDiscEl.style.left = clientX.toFixed(1) + "px";
              frisbeeDiscEl.style.top = clientY.toFixed(1) + "px";
            }
            window.webkit?.messageHandlers?.potepup?.postMessage({ type: "frisbeeGrabStarted" });
          }

          function cancelFallbackGrab() {
            if (!state.frisbee.grabbing) return;
            state.frisbee.grabbing = false;
            state.frisbee.active = false;
            state.frisbee.phase = "IDLE";
            if (frisbeeDiscEl) {
              frisbeeDiscEl.classList.remove("grabbing", "active");
            }
            window.webkit?.messageHandlers?.potepup?.postMessage({ type: "frisbeeGrabCancelled" });
          }

          function launchFallbackGlide(startX, startY, targetX, targetY, mode) {
            clearTimeout(state.frisbee.returnTimer);
            clearTimeout(state.frisbee.finishTimer);
            state.frisbee.grabbing = false;
            state.frisbee.active = true;
            state.frisbee.phase = "CHASING";
            state.frisbee.mode = mode;
            state.frisbee.targetX = targetX;
            state.frisbee.targetY = targetY;
            state.frisbee.throws += 1;

            showBubble("🥏 " + mode);
            if (frisbeeDiscEl) {
              frisbeeDiscEl.classList.remove("grabbing", "active");
              frisbeeDiscEl.style.left = startX.toFixed(1) + "px";
              frisbeeDiscEl.style.top = startY.toFixed(1) + "px";
              void frisbeeDiscEl.offsetWidth;
              frisbeeDiscEl.classList.add("active");
              frisbeeDiscEl.style.left = targetX.toFixed(1) + "px";
              frisbeeDiscEl.style.top = targetY.toFixed(1) + "px";
            }

            state.frisbee.returnTimer = setTimeout(function () {
              if (frisbeeDiscEl && state.frisbee.active) {
                frisbeeDiscEl.style.left = state.arena.deskX.toFixed(1) + "px";
                frisbeeDiscEl.style.top = state.arena.deskY.toFixed(1) + "px";
              }
            }, 520);

            state.frisbee.finishTimer = setTimeout(function () {
              state.frisbee.active = false;
              state.frisbee.grabbing = false;
              state.frisbee.phase = "IDLE";
              if (frisbeeDiscEl) frisbeeDiscEl.classList.remove("grabbing", "active");
              window.webkit?.messageHandlers?.potepup?.postMessage({ type: "frisbeeFinished" });
            }, 1150);
          }

          if (deskFrisbeeHitEl) {
            deskFrisbeeHitEl.addEventListener("pointerdown", function (ev) {
              if (ev.button !== 0) return;
              ev.preventDefault();
              startFallbackGrab(ev.clientX, ev.clientY);
            });
          }

          window.addEventListener("pointermove", function (ev) {
            if (!state.frisbee.grabbing) return;
            const nowMs = performance.now();
            const dt = Math.max(0.008, (nowMs - state.frisbee.lastMoveMs) / 1000.0);
            state.frisbee.vx = (ev.clientX - state.frisbee.lastClientX) / dt;
            state.frisbee.vy = (ev.clientY - state.frisbee.lastClientY) / dt;
            state.frisbee.lastClientX = ev.clientX;
            state.frisbee.lastClientY = ev.clientY;
            state.frisbee.lastMoveMs = nowMs;
            if (frisbeeDiscEl) {
              frisbeeDiscEl.style.left = ev.clientX.toFixed(1) + "px";
              frisbeeDiscEl.style.top = ev.clientY.toFixed(1) + "px";
            }
          });

          window.addEventListener("pointerup", function (ev) {
            if (!state.frisbee.grabbing) return;
            const releaseX = ev.clientX;
            const releaseY = ev.clientY;
            const targetX = Math.max(80, Math.min(state.arena.arenaWidth - 80, releaseX + state.frisbee.vx * 0.35));
            const targetY = Math.max(80, Math.min(state.arena.arenaHeight - 80, releaseY + state.frisbee.vy * 0.35));
            window.webkit?.messageHandlers?.potepup?.postMessage({
              type: "frisbeeThrown",
              mode: "auto",
              vx: state.frisbee.vx,
              vy: state.frisbee.vy,
              targetX: targetX,
              targetY: targetY
            });
            launchFallbackGlide(releaseX, releaseY, targetX, targetY, "auto");
          });

          window.addEventListener("pointercancel", function () {
            cancelFallbackGrab();
          });

          window.addEventListener("keydown", function (ev) {
            if (ev.key === "Escape" && state.frisbee.grabbing) {
              cancelFallbackGrab();
            }
          });

          window.PotePupBridge = {
            onKeyDown: function (code, label) {
              const display = label || code;
              state.pressed.set(code, display);
              renderKeys();
              showBubble(display + " (" + code + ")");
            },
            onKeyUp: function (code) {
              state.pressed.delete(code);
              renderKeys();
            },
            onMouseMove: function (nx, ny) {
              const x = Math.max(-1, Math.min(1, Number(nx) || 0));
              const y = Math.max(-1, Math.min(1, Number(ny) || 0));
              const pctX = (x * 0.5 + 0.5) * 100;
              const pctY = (y * 0.5 + 0.5) * 100;
              gazeDot.style.left = pctX.toFixed(1) + "%";
              gazeDot.style.top = pctY.toFixed(1) + "%";
              const sx = (x >= 0 ? "+" : "") + x.toFixed(2);
              const sy = (y >= 0 ? "+" : "") + y.toFixed(2);
              mouseCoords.textContent = "Gaze: " + sx + ", " + sy;
            },
            onMouseDown: function (button) {
              const key = normalizeButton(button);
              const el = key && document.getElementById("btn-" + key);
              if (el) el.classList.add("down");
            },
            onMouseUp: function (button) {
              const key = normalizeButton(button);
              const el = key && document.getElementById("btn-" + key);
              if (el) el.classList.remove("down");
            },
            batchInput: function (batch) {
              if (!batch || typeof batch !== "object") return;
              if (batch.mouse && typeof batch.mouse.nx === "number" && typeof batch.mouse.ny === "number") {
                this.onMouseMove(batch.mouse.nx, batch.mouse.ny);
              }
              if (Array.isArray(batch.events)) {
                for (let i = 0; i < batch.events.length; i++) {
                  const ev = batch.events[i];
                  if (!ev) continue;
                  if (ev.t === "keyDown") this.onKeyDown(ev.code, ev.label);
                  else if (ev.t === "keyUp") this.onKeyUp(ev.code);
                  else if (ev.t === "mouseDown") this.onMouseDown(ev.button);
                  else if (ev.t === "mouseUp") this.onMouseUp(ev.button);
                }
              }
            },
            setBreed: function (breedId) {
              applyBreed(breedId);
            },
            setScale: function (scale, ratio) {
              if (typeof scale === "number" && isFinite(scale)) {
                state.scale = scale;
              }
              const r = (typeof ratio === "number" && isFinite(ratio)) ? Math.max(0.1, Math.min(1.0, ratio)) : 1.0;
              state.arena.visualRatio = r;
              if (stageEl && !state.arena.active) {
                stageEl.style.transition = "none";
                stageEl.style.transformOrigin = "center center";
                stageEl.style.willChange = "transform";
                stageEl.style.transform = "translate3d(0,0,0) scale3d(" + r.toFixed(5) + "," + r.toFixed(5) + ",1)";
              }
              renderHostState();
            },
            setArenaLayout: function (cfg) {
              if (!cfg || typeof cfg !== "object") return;
              const active = Boolean(cfg.active);
              const arenaWidth = (typeof cfg.arenaWidth === "number" && isFinite(cfg.arenaWidth)) ? cfg.arenaWidth : 540;
              const arenaHeight = (typeof cfg.arenaHeight === "number" && isFinite(cfg.arenaHeight)) ? cfg.arenaHeight : 472;
              const deskX = (typeof cfg.deskX === "number" && isFinite(cfg.deskX)) ? cfg.deskX : arenaWidth * 0.5;
              const deskY = (typeof cfg.deskY === "number" && isFinite(cfg.deskY)) ? cfg.deskY : arenaHeight * 0.5;
              const vr = (typeof cfg.visualRatio === "number" && isFinite(cfg.visualRatio))
                ? Math.max(0.1, Math.min(1.0, cfg.visualRatio))
                : state.arena.visualRatio;

              state.arena = {
                active: active,
                arenaWidth: arenaWidth,
                arenaHeight: arenaHeight,
                deskX: deskX,
                deskY: deskY,
                visualRatio: vr
              };

              if (stageEl) {
                stageEl.style.transition = "none";
                stageEl.style.willChange = "transform";
                if (active) {
                  stageEl.classList.add("arena-active");
                  stageEl.style.left = deskX.toFixed(2) + "px";
                  stageEl.style.top = deskY.toFixed(2) + "px";
                  stageEl.style.transformOrigin = "center center";
                  stageEl.style.transform = "translate3d(-50%,-50%,0) scale3d(" + vr.toFixed(5) + "," + vr.toFixed(5) + ",1)";
                } else {
                  stageEl.classList.remove("arena-active");
                  stageEl.style.left = "";
                  stageEl.style.top = "";
                  stageEl.style.transformOrigin = "center center";
                  stageEl.style.transform = "translate3d(0,0,0) scale3d(" + vr.toFixed(5) + "," + vr.toFixed(5) + ",1)";
                }
              }
              if (!active) {
                clearTimeout(state.frisbee.returnTimer);
                clearTimeout(state.frisbee.finishTimer);
                state.frisbee.grabbing = false;
                state.frisbee.active = false;
                state.frisbee.phase = "IDLE";
                if (frisbeeDiscEl) frisbeeDiscEl.classList.remove("grabbing", "active");
              }
            },
            throwFrisbee: function (payload) {
              const cfg = (payload && typeof payload === "object") ? payload : {};
              const mode = typeof cfg.mode === "string" ? cfg.mode : "auto";
              const targetX = (typeof cfg.targetX === "number" && isFinite(cfg.targetX)) ? cfg.targetX : state.arena.deskX;
              const targetY = (typeof cfg.targetY === "number" && isFinite(cfg.targetY)) ? cfg.targetY : state.arena.deskY;
              launchFallbackGlide(state.arena.deskX, state.arena.deskY, targetX, targetY, mode);
            },
            setMusicPlaying: function (playing) {
              state.musicPlaying = Boolean(playing);
              renderHostState();
            },
            setOptions: function (options) {
              if (!options || typeof options !== "object") return;
              if (typeof options.showBubbles === "boolean") state.showBubbles = options.showBubbles;
              if (typeof options.scale === "number") state.scale = options.scale;
              if (typeof options.clickThrough === "boolean") state.clickThrough = options.clickThrough;
              if (typeof options.idleAutoPant === "boolean") state.idleAutoPant = options.idleAutoPant;
              if (typeof options.showPeripherals === "boolean") state.showPeripherals = options.showPeripherals;
              if (typeof options.reducedMotion === "boolean") state.reducedMotion = options.reducedMotion;
              if (typeof options.paused === "boolean") state.paused = options.paused;
              if (!state.showBubbles) keyBubble.classList.remove("show");
              renderHostState();
            },
            setHostState: function (host) {
              if (!host || typeof host !== "object") return;
              if (host.breed) applyBreed(host.breed);
              if (typeof host.showBubbles === "boolean") state.showBubbles = host.showBubbles;
              if (typeof host.scale === "number") state.scale = host.scale;
              if (typeof host.clickThrough === "boolean") state.clickThrough = host.clickThrough;
              if (typeof host.optionDragActive === "boolean") state.optionDragActive = host.optionDragActive;
              if (typeof host.idleAutoPant === "boolean") state.idleAutoPant = host.idleAutoPant;
              if (typeof host.showPeripherals === "boolean") state.showPeripherals = host.showPeripherals;
              if (typeof host.reducedMotion === "boolean") state.reducedMotion = host.reducedMotion;
              if (typeof host.paused === "boolean") state.paused = host.paused;
              if (typeof host.musicPlaying === "boolean") state.musicPlaying = host.musicPlaying;
              if (typeof host.accessibilityGranted === "boolean") state.accessibilityGranted = host.accessibilityGranted;
              renderHostState();
            },
            getState: function () {
              return {
                ready: true,
                breed: state.breed,
                pressedKeys: Array.from(state.pressed.keys()),
                arena: Object.assign({}, state.arena),
                frisbee: {
                  phase: state.frisbee.phase,
                  grabbing: state.frisbee.grabbing,
                  active: state.frisbee.active,
                  mode: state.frisbee.mode,
                  targetX: state.frisbee.targetX,
                  targetY: state.frisbee.targetY,
                  throws: state.frisbee.throws
                }
              };
            }
          };

          applyBreed(state.breed);
          renderHostState();

          // Frozen Spec 3.2 cold-start handshake
          window.webkit?.messageHandlers?.potepup?.postMessage({
            type: "ready",
            version: "1.0",
            breeds: ["golden", "samoyed", "husky", "malamute", "jack_russell", "shepherd"]
          });
        })();
      </script>
    </body>
    </html>
    """
}
