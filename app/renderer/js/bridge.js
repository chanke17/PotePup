/* PotePup V1 Standard Native Bridge (window.PotePupBridge) + Ready Handshake + Web Playable Dock
 * Conforms strictly to docs/v1-original-breeds-native-spec.md Section 3.2
 */
(function (global) {
  "use strict";

  function parseQuery() {
    var out = {};
    try {
      var search = global.location && global.location.search ? global.location.search : "";
      if (!search || search.length <= 1) return out;
      var pairs = search.slice(1).split("&");
      for (var i = 0; i < pairs.length; i++) {
        var kv = pairs[i].split("=");
        if (!kv[0]) continue;
        out[decodeURIComponent(kv[0])] = kv[1] !== undefined ? decodeURIComponent(kv[1]) : "";
      }
    } catch (e) {
      // Ignore malformed query string
    }
    return out;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function parseEyeScale(raw, fallback) {
    if (raw === undefined || raw === null) return fallback;
    if (typeof raw === "string" && raw.trim() === "") return fallback;
    var n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(clamp(n, 0.75, 1.65) * 1000) / 1000;
  }

  function bootstrap() {
    var ns = global.PotePup;
    if (!ns || !ns.BREEDS || !ns.PetSvgEngine || !ns.PetPeripherals || !ns.PetController) {
      console.error("[PotePup] Missing core renderer modules.");
      return;
    }

    var query = parseQuery();
    var hasNativeHandler = !!(
      global.webkit &&
      global.webkit.messageHandlers &&
      global.webkit.messageHandlers.potepup &&
      typeof global.webkit.messageHandlers.potepup.postMessage === "function"
    );
    var isNative = query.native === "1" || hasNativeHandler;
    var isClean = query.clean === "1" || query.hud === "0" || query.demo === "1";
    // Show sleek floating bottom pill dock by default in standalone browser when NOT ?native=1 / ?clean=1 / ?demo=1
    var isPreview = !isNative && !isClean;

    document.body.setAttribute("data-native", isNative ? "1" : "0");
    document.body.setAttribute("data-preview", isPreview ? "1" : "0");

    var initialBg = "transparent";
    if (!isNative) {
      if (query.bg && (query.bg === "dark" || query.bg === "light" || query.bg === "warm" || query.bg === "checker" || query.bg === "transparent")) {
        initialBg = query.bg;
      } else if (isPreview) {
        initialBg = "warm";
      }
    }
    document.body.setAttribute("data-bg", initialBg);

    var initialBreed = (query.breed && ns.BREEDS[query.breed]) ? query.breed : "golden";
    var initialEyeScale = parseEyeScale(query.eyeScale, 1.28);
    var initialMusicPlaying = query.music === "1" || query.music === "true";

    var dogSvg = document.getElementById("pet-dog-svg");
    var periphSvg = document.getElementById("pet-peripherals");
    var bubblesSvg = document.getElementById("pet-bubbles");
    var scaleBox = document.getElementById("pet-scale-box");
    var stageWrap = document.getElementById("pet-stage");
    var previewHud = document.getElementById("preview-hud");

    var engine = new ns.PetSvgEngine(dogSvg, initialBreed);
    var peripherals = new ns.PetPeripherals(periphSvg, bubblesSvg);
    var controller = new ns.PetController({
      engine: engine,
      peripherals: peripherals,
      scaleBox: stageWrap || scaleBox,
      isNative: isNative,
      initialEyeScale: initialEyeScale,
      initialMusicPlaying: initialMusicPlaying
    });

    var frisbee = ns.PetFrisbeeSystem
      ? new ns.PetFrisbeeSystem({
          controller: controller,
          engine: engine,
          stageWrap: stageWrap,
          scaleBox: scaleBox,
          isNative: isNative
        })
      : null;
    if (frisbee) {
      controller.attachFrisbee(frisbee);
    }

    var syncHud = function () {};
    var invalidateStageRect = function () {};
    var syncScaleHudLabel = function () {};
    var rebuildCustomHudPills = function () {};

    var builtinBreedSet = {};
    var builtinBreedsList = ns.BUILTIN_BREEDS || ["golden", "samoyed", "husky", "malamute", "jack_russell", "shepherd"];
    for (var bbi = 0; bbi < builtinBreedsList.length; bbi++) {
      builtinBreedSet[builtinBreedsList[bbi]] = true;
    }
    var builtinKbSet = {};
    var builtinKbList = ns.BUILTIN_KB_THEMES || ["cream", "espresso", "sakura", "mint"];
    for (var bki = 0; bki < builtinKbList.length; bki++) {
      builtinKbSet[builtinKbList[bki]] = true;
    }

    var customSkins = {};
    var customSkinOrder = [];
    var customKbThemes = {};
    var customKbThemeOrder = [];

    function parsePackInput(packOrJson) {
      if (typeof packOrJson === "string") {
        if (packOrJson.indexOf("\0") !== -1) {
          return { ok: false, errors: [{ code: "NULL_BYTE", path: "$", message: "JSON contains null byte." }], value: null };
        }
        try {
          var parsed = JSON.parse(packOrJson, function (k, v) {
            if (k === "__proto__" || k === "constructor" || k === "prototype") {
              throw new Error('Forbidden key "' + k + '"');
            }
            return v;
          });
          return { ok: true, errors: [], value: parsed };
        } catch (err) {
          return {
            ok: false,
            errors: [{ code: "INVALID_JSON", path: "$", message: err && err.message ? err.message : String(err) }],
            value: null
          };
        }
      }
      if (packOrJson && typeof packOrJson === "object" && !Array.isArray(packOrJson)) {
        return { ok: true, errors: [], value: packOrJson };
      }
      return { ok: false, errors: [{ code: "INVALID_ROOT", path: "$", message: "Expected pack object or JSON string." }], value: null };
    }

    function setPreviewBackground(bg) {
      if (isNative) return;
      var valid = (bg === "dark" || bg === "light" || bg === "warm" || bg === "checker" || bg === "transparent")
        ? bg
        : "transparent";
      document.body.setAttribute("data-bg", valid);
      syncHud();
    }

    // Mount frozen standard global bridge: window.PotePupBridge
    var bridge = {
      onKeyDown: function (code, label) {
        try {
          controller.onKeyDown(code, label);
        } catch (e) {
          // Idempotent fault-tolerant bridge
        }
      },

      onKeyUp: function (code) {
        try {
          controller.onKeyUp(code);
        } catch (e) {
          // Idempotent fault-tolerant bridge
        }
      },

      onMouseMove: function (nx, ny) {
        try {
          controller.onMouseMove(nx, ny);
        } catch (e) {
          // Idempotent fault-tolerant bridge
        }
      },

      onMouseDown: function (button) {
        try {
          controller.onMouseDown(button);
        } catch (e) {
          // Idempotent fault-tolerant bridge
        }
      },

      onMouseUp: function (button) {
        try {
          controller.onMouseUp(button);
        } catch (e) {
          // Idempotent fault-tolerant bridge
        }
      },

      batchInput: function (payload) {
        if (!payload) return;
        try {
          var m = payload.mouse;
          if (m && typeof m.nx === "number" && typeof m.ny === "number") {
            bridge.onMouseMove(m.nx, m.ny);
          }
          var events = payload.events;
          if (events && events.length) {
            for (var i = 0; i < events.length; i++) {
              var ev = events[i];
              if (!ev) continue;
              switch (ev.t) {
                case "keyDown":
                  bridge.onKeyDown(ev.code, ev.label);
                  break;
                case "keyUp":
                  bridge.onKeyUp(ev.code);
                  break;
                case "mouseDown":
                  bridge.onMouseDown(ev.button);
                  break;
                case "mouseUp":
                  bridge.onMouseUp(ev.button);
                  break;
              }
            }
          }
        } catch (e) {
          // Idempotent fault-tolerant bridge
        }
      },

      setBreed: function (breedId) {
        try {
          var active = controller.setBreed(breedId);
          syncHud();
          return active;
        } catch (e) {
          return controller.engine.preset.id;
        }
      },

      setOptions: function (options) {
        try {
          var onlyScale =
            options &&
            typeof options === "object" &&
            options.scale !== undefined &&
            Object.keys(options).length === 1;
          var merged = controller.setOptions(options);
          if (onlyScale) {
            invalidateStageRect();
            syncScaleHudLabel(merged.scale);
          } else {
            if (options && options.scale !== undefined) invalidateStageRect();
            syncHud();
          }
          return merged;
        } catch (e) {
          return controller.getOptions();
        }
      },

      setScale: function (scale, visualRatio) {
        try {
          var activeScale = controller.setScale(scale, visualRatio);
          invalidateStageRect();
          if (frisbee) frisbee.invalidateMetrics();
          syncScaleHudLabel(activeScale);
          return activeScale;
        } catch (e) {
          return controller.options.scale;
        }
      },

      setMusicPlaying: function (playing) {
        try {
          var active = controller.setMusicPlaying(playing);
          syncHud();
          return active;
        } catch (e) {
          return !!controller.musicPlaying;
        }
      },

      setArenaLayout: function (layout) {
        try {
          if (!frisbee) return null;
          var res = frisbee.setArenaLayout(layout);
          invalidateStageRect();
          syncHud();
          return res;
        } catch (e) {
          return null;
        }
      },

      throwFrisbee: function (opts) {
        try {
          if (!frisbee) return null;
          controller._touchActive(performance.now());
          var res = frisbee.throwFrisbee(opts || {});
          syncHud();
          return res;
        } catch (e) {
          return null;
        }
      },

      getFrisbeeState: function () {
        return frisbee ? frisbee.getState() : null;
      },

      getState: function () {
        return controller.getState();
      },

      setDragging: function (active, vx, vy) {
        try {
          return controller.setDragging(active, vx, vy);
        } catch (e) {
          return false;
        }
      },

      setMoodDemo: function (mode) {
        try {
          var active = controller.setMoodDemo(mode);
          syncHud();
          return active;
        } catch (e) {
          return "auto";
        }
      },

      getStats: function () {
        try {
          return controller.getStats();
        } catch (e) {
          return { todayKeystrokes: 0, kpm: 0, peakKpm: 0, headPats: 0, frisbeeThrows: 0, dateKey: "" };
        }
      },

      resetStats: function () {
        try {
          var res = controller.resetStats();
          syncHud();
          return res;
        } catch (e) {
          return bridge.getStats();
        }
      },

      loadStats: function (snapshot) {
        try {
          var res = controller.loadStats(snapshot);
          syncHud();
          return res;
        } catch (e) {
          return bridge.getStats();
        }
      },

      getSunglassesAlignmentReport: function () {
        return ns.getSunglassesAlignmentReport ? ns.getSunglassesAlignmentReport(ns.BREEDS) : [];
      },

      // Non-breaking web playable & verification helpers
      setMouthMode: function (mode) {
        controller.setMouthMode(mode);
        syncHud();
      },

      setDemoMode: function (mode) {
        controller.setDemoMode(mode);
        syncHud();
      },

      setZeroDeform: function (enabled) {
        controller.setZeroDeform(enabled);
      },

      setCropToDog: function (enabled) {
        engine.setCropToDog(enabled);
      },

      setPreviewBackground: function (bg) {
        setPreviewBackground(bg);
      },

      stepSimulation: function (frames, dt) {
        return controller.stepSimulation(frames, dt);
      },

      getBreeds: function () {
        return ns.BREED_ORDER.map(function (id) {
          var b = ns.BREEDS[id];
          return {
            id: b.id,
            name: b.name,
            nameEn: b.nameEn,
            sizeClass: b.sizeClass,
            proportions: b.proportions,
            components: b.components,
            diyZones: b.diyZones || null
          };
        });
      },

      setBreedDiyZones: function (breedId, diyZones) {
        if (typeof ns.setBreedDiyZones === "function") {
          var updated = ns.setBreedDiyZones(breedId, diyZones);
          if (controller && controller.engine && controller.engine.preset && controller.engine.preset.id === breedId) {
            controller.renderOnce(0);
          }
          return updated;
        }
        return null;
      },

      getKeyCoords: function () {
        return peripherals.getAllKeyCoords();
      },

      registerCustomSkin: function (packOrJson) {
        try {
          var loader = global.PotePupSkinLoader;
          if (!loader || typeof loader.toRuntimeBreed !== "function") {
            return { ok: false, errors: [{ code: "LOADER_MISSING", path: "$", message: "PotePupSkinLoader unavailable." }] };
          }
          var parsed = parsePackInput(packOrJson);
          if (!parsed.ok) {
            return { ok: false, errors: parsed.errors };
          }
          var res = loader.toRuntimeBreed(parsed.value);
          if (!res.ok || !res.preset || !res.asset) {
            return { ok: false, errors: res.errors || [{ code: "INVALID_SKIN", path: "$", message: "Invalid skin pack." }] };
          }

          var preset = res.preset;
          var asset = res.asset;
          var id = preset.id;
          if (builtinBreedSet[id]) {
            return { ok: false, errors: [{ code: "BUILTIN_ID_COLLISION", path: "$.id", message: 'Cannot overwrite built-in breed "' + id + '".' }] };
          }

          var defaultHp = typeof ns.deriveDefaultHeadphoneSpec === "function"
            ? ns.deriveDefaultHeadphoneSpec(preset.anchors, preset.sizeClass)
            : { uCenter: -6.0, vCup: -15.0, halfSpan: 73.0, archV: 54.0 };
          var mergedHpSpec = preset.headphoneSpec
            ? Object.assign({}, defaultHp, preset.headphoneSpec)
            : defaultHp;

          if (ns.HEADPHONE_SPECS) {
            ns.HEADPHONE_SPECS[id] = mergedHpSpec;
          }
          if (typeof ns.buildAlignedHeadphoneRig === "function") {
            preset.headphoneRig = ns.buildAlignedHeadphoneRig(preset.anchors, mergedHpSpec);
          }

          ns.BREEDS[id] = preset;
          ns.BREED_ASSETS = ns.BREED_ASSETS || {};
          ns.BREED_ASSETS[id] = asset;
          if (ns.BREED_ORDER.indexOf(id) === -1) {
            ns.BREED_ORDER.push(id);
          }
          if (customSkinOrder.indexOf(id) === -1) {
            customSkinOrder.push(id);
          }
          customSkins[id] = {
            id: id,
            name: preset.name,
            sizeClass: preset.sizeClass
          };

          if (typeof engine.preloadBreedCore === "function") {
            engine.preloadBreedCore(id, false);
          }
          if (controller.engine && controller.engine.preset && controller.engine.preset.id === id) {
            controller.setBreed(id);
          }

          rebuildCustomHudPills();
          syncHud();
          return { ok: true, id: id, name: preset.name, sizeClass: preset.sizeClass };
        } catch (e) {
          return { ok: false, errors: [{ code: "REGISTER_ERROR", path: "$", message: e && e.message ? e.message : String(e) }] };
        }
      },

      removeCustomSkin: function (skinId) {
        try {
          if (typeof skinId !== "string" || !skinId || builtinBreedSet[skinId]) {
            return { ok: false, removed: false, id: skinId || "", activeBreed: controller.engine.preset.id };
          }
          var existed = !!customSkins[skinId];
          if (controller.engine && controller.engine.preset && controller.engine.preset.id === skinId) {
            controller.setBreed("golden");
          }
          if (typeof engine.unregisterCoreAsset === "function") {
            engine.unregisterCoreAsset(skinId);
          }
          delete ns.BREEDS[skinId];
          if (ns.BREED_ASSETS) delete ns.BREED_ASSETS[skinId];
          if (ns.HEADPHONE_SPECS) delete ns.HEADPHONE_SPECS[skinId];
          delete customSkins[skinId];

          var orderIdx = ns.BREED_ORDER.indexOf(skinId);
          if (orderIdx !== -1) ns.BREED_ORDER.splice(orderIdx, 1);
          var customIdx = customSkinOrder.indexOf(skinId);
          if (customIdx !== -1) customSkinOrder.splice(customIdx, 1);

          rebuildCustomHudPills();
          syncHud();
          return { ok: true, removed: existed, id: skinId, activeBreed: controller.engine.preset.id };
        } catch (e) {
          return { ok: false, removed: false, id: skinId || "", activeBreed: controller.engine.preset.id };
        }
      },

      registerCustomKbTheme: function (themeOrJson) {
        try {
          var loader = global.PotePupSkinLoader;
          if (!loader || typeof loader.validateKbThemePack !== "function") {
            return { ok: false, errors: [{ code: "LOADER_MISSING", path: "$", message: "PotePupSkinLoader unavailable." }] };
          }
          var parsed = parsePackInput(themeOrJson);
          if (!parsed.ok) {
            return { ok: false, errors: parsed.errors };
          }
          var val = loader.validateKbThemePack(parsed.value);
          if (!val.valid || !val.normalized) {
            return { ok: false, errors: val.errors || [{ code: "INVALID_KB_THEME", path: "$", message: "Invalid keyboard theme pack." }] };
          }
          var norm = val.normalized;
          var id = norm.id;
          if (builtinKbSet[id]) {
            return { ok: false, errors: [{ code: "BUILTIN_ID_COLLISION", path: "$.id", message: 'Cannot overwrite built-in keyboard theme "' + id + '".' }] };
          }
          if (typeof ns.toRuntimeKbTheme !== "function" || !ns.KB_THEMES) {
            return { ok: false, errors: [{ code: "CUSTOMIZATION_MISSING", path: "$", message: "Customization module unavailable." }] };
          }
          var runtimeTheme = ns.toRuntimeKbTheme(norm);
          ns.KB_THEMES[id] = runtimeTheme;
          if (ns.KB_THEME_ORDER && ns.KB_THEME_ORDER.indexOf(id) === -1) {
            ns.KB_THEME_ORDER.push(id);
          }
          if (customKbThemeOrder.indexOf(id) === -1) {
            customKbThemeOrder.push(id);
          }
          customKbThemes[id] = { id: id, name: runtimeTheme.name };

          if (controller.options && controller.options.kbTheme === id) {
            controller.setOptions({ kbTheme: id });
          }

          rebuildCustomHudPills();
          syncHud();
          return { ok: true, id: id, name: runtimeTheme.name };
        } catch (e) {
          return { ok: false, errors: [{ code: "REGISTER_ERROR", path: "$", message: e && e.message ? e.message : String(e) }] };
        }
      },

      removeCustomKbTheme: function (themeId) {
        try {
          if (typeof themeId !== "string" || !themeId || builtinKbSet[themeId]) {
            return { ok: false, removed: false, id: themeId || "", activeKbTheme: controller.options.kbTheme };
          }
          var existed = !!customKbThemes[themeId];
          if (controller.options && controller.options.kbTheme === themeId) {
            controller.setOptions({ kbTheme: "cream" });
          }
          if (ns.KB_THEMES) delete ns.KB_THEMES[themeId];
          if (ns.KB_THEME_ORDER) {
            var orderIdx = ns.KB_THEME_ORDER.indexOf(themeId);
            if (orderIdx !== -1) ns.KB_THEME_ORDER.splice(orderIdx, 1);
          }
          delete customKbThemes[themeId];
          var customIdx = customKbThemeOrder.indexOf(themeId);
          if (customIdx !== -1) customKbThemeOrder.splice(customIdx, 1);

          rebuildCustomHudPills();
          syncHud();
          return { ok: true, removed: existed, id: themeId, activeKbTheme: controller.options.kbTheme };
        } catch (e) {
          return { ok: false, removed: false, id: themeId || "", activeKbTheme: controller.options.kbTheme };
        }
      },

      listCustomIds: function () {
        return {
          skins: customSkinOrder.map(function (id) {
            var item = customSkins[id];
            return { id: item.id, name: item.name, sizeClass: item.sizeClass };
          }),
          kbThemes: customKbThemeOrder.map(function (id) {
            var item = customKbThemes[id];
            return { id: item.id, name: item.name };
          })
        };
      }
    };

    global.PotePupBridge = bridge;
    ns.controller = controller;
    ns.engine = engine;
    ns.peripherals = peripherals;
    ns.frisbee = frisbee;

    // Optional URL query overrides for instant playable / verification presets
    var queryPatch = {};
    if (query.kbTheme) queryPatch.kbTheme = query.kbTheme;
    if (query.rgbMode) queryPatch.rgbMode = query.rgbMode;
    if (query.accessory) queryPatch.accessory = query.accessory;
    if (query.soundProfile) queryPatch.soundProfile = query.soundProfile;
    if (query.flip === "1" || query.horizontalFlip === "1") queryPatch.horizontalFlip = true;
    if (query.sticker === "1" || query.stickerOutline === "1") queryPatch.stickerOutline = true;
    if (query.greenScreen === "1" || query.greenscreen === "1") queryPatch.greenScreen = true;
    if (Object.keys(queryPatch).length > 0) {
      controller.setOptions(queryPatch);
    }
    if (query.mood) {
      controller.setMoodDemo(query.mood);
    }

    // Bind sleek floating bottom pill + frosted-glass 4-tab Settings modal when NOT native and NOT clean/demo
    if (isPreview && previewHud) {
      previewHud.hidden = false;

      var settingsModal = document.getElementById("pp-settings-modal");
      var settingsBackdrop = document.getElementById("pp-settings-backdrop");
      var btnOpenSettings = document.getElementById("btn-hud-settings");
      var btnCloseSettings = document.getElementById("btn-close-settings");
      var btnBreedMenu = document.getElementById("btn-hud-breed-menu");
      var breedBtnLabel = document.getElementById("hud-breed-btn-label");
      var breedPopover = document.getElementById("hud-breed-popover");
      var quickBreedList = document.getElementById("hud-quick-breed-list");

      var hudContainers = [previewHud];
      if (settingsModal) hudContainers.push(settingsModal);

      function queryAllHud(selector) {
        var out = [];
        for (var cIdx = 0; cIdx < hudContainers.length; cIdx++) {
          var list = hudContainers[cIdx].querySelectorAll(selector);
          for (var nIdx = 0; nIdx < list.length; nIdx++) {
            out.push(list[nIdx]);
          }
        }
        return out;
      }

      function setBreedPopoverOpen(open) {
        if (!breedPopover || !btnBreedMenu) return;
        breedPopover.hidden = !open;
        btnBreedMenu.setAttribute("aria-expanded", open ? "true" : "false");
      }

      function setSettingsModalOpen(open) {
        if (!settingsModal || !btnOpenSettings) return;
        if (open) setBreedPopoverOpen(false);
        settingsModal.hidden = !open;
        btnOpenSettings.setAttribute("aria-expanded", open ? "true" : "false");
      }

      if (btnBreedMenu) {
        btnBreedMenu.addEventListener("click", function (ev) {
          ev.stopPropagation();
          var willOpen = breedPopover ? breedPopover.hidden : false;
          setBreedPopoverOpen(willOpen);
        });
      }

      if (btnOpenSettings) {
        btnOpenSettings.addEventListener("click", function (ev) {
          ev.stopPropagation();
          var willOpen = settingsModal ? settingsModal.hidden : false;
          setSettingsModalOpen(willOpen);
        });
      }

      if (btnCloseSettings) {
        btnCloseSettings.addEventListener("click", function () {
          setSettingsModalOpen(false);
        });
      }

      if (settingsBackdrop) {
        settingsBackdrop.addEventListener("click", function () {
          setSettingsModalOpen(false);
        });
      }

      document.addEventListener("click", function (ev) {
        if (breedPopover && !breedPopover.hidden) {
          if (!ev.target || !ev.target.closest || (!ev.target.closest("#hud-breed-popover") && !ev.target.closest("#btn-hud-breed-menu"))) {
            setBreedPopoverOpen(false);
          }
        }
      });

      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") {
          if (settingsModal && !settingsModal.hidden) setSettingsModalOpen(false);
          if (breedPopover && !breedPopover.hidden) setBreedPopoverOpen(false);
        }
      });

      var breedBadge = document.getElementById("hud-breed-badge");
      var statsPill = document.getElementById("hud-stats-pill");
      var statusLine = document.getElementById("hud-status-line");
      var chkBubbles = document.getElementById("chk-bubbles");
      var chkMouseBubbles = document.getElementById("chk-mouse-bubbles");
      var chkPeripherals = document.getElementById("chk-peripherals");
      var chkAutoPant = document.getElementById("chk-autopant");
      var chkMusic = document.getElementById("chk-music");
      var chkReduced = document.getElementById("chk-reduced");
      var chkFlip = document.getElementById("chk-flip");
      var chkSticker = document.getElementById("chk-sticker");
      var chkGreenScreen = document.getElementById("chk-greenscreen");
      var chkHeadPat = document.getElementById("chk-headpat");
      var chkLift = document.getElementById("chk-lift");
      var chkIdleNap = document.getElementById("chk-idlenap");
      var chkFastMood = document.getElementById("chk-fastmood");
      var rngScale = document.getElementById("rng-scale");
      var lblScale = document.getElementById("lbl-scale");
      var rngVolume = document.getElementById("rng-volume");
      var lblVolume = document.getElementById("lbl-volume");
      var stKeys = document.getElementById("st-keys");
      var stKpm = document.getElementById("st-kpm");
      var stPeak = document.getElementById("st-peak");
      var stPats = document.getElementById("st-pats");
      var stFrisbee = document.getElementById("st-frisbee");
      var btnLiftDemo = document.getElementById("btn-lift-demo");
      var btnResetStats = document.getElementById("btn-reset-stats");
      var breedPillsGroup = document.getElementById("hud-breed-pills");
      var kbThemePillsGroup = document.getElementById("hud-kb-theme-pills");
      var btnImportPack = document.getElementById("btn-import-pack");
      var inputCustomPack = document.getElementById("input-custom-pack");
      var hudToast = document.getElementById("hud-custom-toast");
      var hudToastTimer = 0;

      function showHudToast(message, isError) {
        if (!hudToast) return;
        hudToast.textContent = String(message || "");
        hudToast.classList.toggle("is-error", !!isError);
        hudToast.hidden = false;
        if (hudToastTimer) global.clearTimeout(hudToastTimer);
        hudToastTimer = global.setTimeout(function () {
          hudToast.hidden = true;
        }, isError ? 4200 : 2600);
      }

      rebuildCustomHudPills = function () {
        var loader = global.PotePupSkinLoader;
        if (quickBreedList) {
          quickBreedList.querySelectorAll("[data-custom-pill='1']").forEach(function (n) { n.remove(); });
          for (var qi = 0; qi < customSkinOrder.length; qi++) {
            (function (skin) {
              var qbtn = document.createElement("button");
              qbtn.className = "hud-popover-item";
              qbtn.type = "button";
              qbtn.setAttribute("data-custom-pill", "1");
              qbtn.setAttribute("data-breed", skin.id);
              qbtn.textContent = skin.name;
              qbtn.addEventListener("click", function () {
                bridge.setBreed(skin.id);
                setBreedPopoverOpen(false);
              });
              quickBreedList.appendChild(qbtn);
            })(customSkins[customSkinOrder[qi]]);
          }
        }

        if (breedPillsGroup) {
          breedPillsGroup.querySelectorAll("[data-custom-pill='1']").forEach(function (n) { n.remove(); });
          for (var si = 0; si < customSkinOrder.length; si++) {
            (function (skin) {
              var wrap = document.createElement("span");
              wrap.className = "hud-custom-pill-wrap";
              wrap.setAttribute("data-custom-pill", "1");

              var btn = document.createElement("button");
              btn.className = "hud-pill hud-pill-custom";
              btn.type = "button";
              btn.setAttribute("data-breed", skin.id);
              btn.textContent = skin.name;
              btn.addEventListener("click", function () {
                bridge.setBreed(skin.id);
              });

              var del = document.createElement("button");
              del.className = "hud-pill-del";
              del.type = "button";
              del.title = "移除自定义皮肤";
              del.setAttribute("aria-label", "移除 " + skin.name);
              del.textContent = "×";
              del.addEventListener("click", function (ev) {
                ev.stopPropagation();
                if (loader && typeof loader.removeCustomPack === "function") {
                  loader.removeCustomPack(skin.id, "skin");
                }
                bridge.removeCustomSkin(skin.id);
                showHudToast("已移除皮肤：" + skin.name, false);
              });

              wrap.appendChild(btn);
              wrap.appendChild(del);
              breedPillsGroup.appendChild(wrap);
            })(customSkins[customSkinOrder[si]]);
          }
        }

        if (kbThemePillsGroup) {
          kbThemePillsGroup.querySelectorAll("[data-custom-pill='1']").forEach(function (n) { n.remove(); });
          for (var ki = 0; ki < customKbThemeOrder.length; ki++) {
            (function (theme) {
              var wrap = document.createElement("span");
              wrap.className = "hud-custom-pill-wrap";
              wrap.setAttribute("data-custom-pill", "1");

              var btn = document.createElement("button");
              btn.className = "hud-pill hud-pill-custom";
              btn.type = "button";
              btn.setAttribute("data-kb-theme", theme.id);
              btn.textContent = theme.name;
              btn.addEventListener("click", function () {
                bridge.setOptions({ kbTheme: theme.id });
              });

              var del = document.createElement("button");
              del.className = "hud-pill-del";
              del.type = "button";
              del.title = "移除自定义键盘主题";
              del.setAttribute("aria-label", "移除 " + theme.name);
              del.textContent = "×";
              del.addEventListener("click", function (ev) {
                ev.stopPropagation();
                if (loader && typeof loader.removeCustomPack === "function") {
                  loader.removeCustomPack(theme.id, "kb");
                }
                bridge.removeCustomKbTheme(theme.id);
                showHudToast("已移除键盘主题：" + theme.name, false);
              });

              wrap.appendChild(btn);
              wrap.appendChild(del);
              kbThemePillsGroup.appendChild(wrap);
            })(customKbThemes[customKbThemeOrder[ki]]);
          }
        }
      };

      function handleImportedSkinPack(pack) {
        var loader = global.PotePupSkinLoader;
        var reg = bridge.registerCustomSkin(pack);
        if (!reg.ok) {
          var msg = (reg.errors && reg.errors[0] && reg.errors[0].message) || "皮肤包校验失败";
          showHudToast("导入失败：" + msg, true);
          return;
        }
        if (loader && typeof loader.saveCustomPack === "function") {
          loader.saveCustomPack(pack);
        }
        bridge.setBreed(reg.id);
        showHudToast("已导入自定义狗狗：" + reg.name, false);
      }

      function handleImportedKbThemePack(pack) {
        var loader = global.PotePupSkinLoader;
        var reg = bridge.registerCustomKbTheme(pack);
        if (!reg.ok) {
          var msg = (reg.errors && reg.errors[0] && reg.errors[0].message) || "键盘主题包校验失败";
          showHudToast("导入失败：" + msg, true);
          return;
        }
        if (loader && typeof loader.saveCustomPack === "function") {
          loader.saveCustomPack(pack);
        }
        bridge.setOptions({ kbTheme: reg.id });
        showHudToast("已导入键盘主题：" + reg.name, false);
      }

      // Restore persisted custom skins & keyboard themes from localStorage on web preview startup
      if (global.PotePupSkinLoader && typeof global.PotePupSkinLoader.listCustomPacks === "function") {
        var savedPacks = global.PotePupSkinLoader.listCustomPacks();
        for (var spIdx = savedPacks.length - 1; spIdx >= 0; spIdx--) {
          var rec = savedPacks[spIdx];
          if (!rec || !rec.pack) continue;
          if (rec.kind === "skin") {
            bridge.registerCustomSkin(rec.pack);
          } else if (rec.kind === "kb") {
            bridge.registerCustomKbTheme(rec.pack);
          }
        }
        rebuildCustomHudPills();
      }

      if (btnImportPack && inputCustomPack) {
        btnImportPack.addEventListener("click", function () {
          inputCustomPack.value = "";
          inputCustomPack.click();
        });
        inputCustomPack.addEventListener("change", function () {
          var files = inputCustomPack.files;
          if (!files || files.length === 0) return;
          if (!global.PotePupSkinLoader || typeof global.PotePupSkinLoader.parseDroppedFiles !== "function") {
            showHudToast("加载器不可用", true);
            return;
          }
          global.PotePupSkinLoader.parseDroppedFiles(files).then(function (result) {
            if (result.ok && result.kind === "skin") {
              handleImportedSkinPack(result.pack);
            } else if (result.ok && result.kind === "kb") {
              handleImportedKbThemePack(result.pack);
            } else {
              var errText = (result.errors && result.errors[0] && result.errors[0].message) || "文件格式无效";
              showHudToast("导入失败：" + errText, true);
            }
          });
        });
      }

      if (global.PotePupSkinLoader && typeof global.PotePupSkinLoader.attachDropZone === "function") {
        global.PotePupSkinLoader.attachDropZone(document.body, {
          onSkinPack: function (pack) {
            handleImportedSkinPack(pack);
          },
          onKbThemePack: function (pack) {
            handleImportedKbThemePack(pack);
          },
          onError: function (errors) {
            var errText = (errors && errors[0] && errors[0].message) || "导入失败";
            showHudToast("导入失败：" + errText, true);
          }
        });
      }

      var activeHudTab = "appearance";
      function setHudTab(tabName) {
        activeHudTab = tabName || "appearance";
        queryAllHud("[data-hud-tab]").forEach(function (t) {
          var isAct = t.getAttribute("data-hud-tab") === activeHudTab;
          t.classList.toggle("active", isAct);
          t.setAttribute("aria-selected", isAct ? "true" : "false");
        });
        queryAllHud("[data-hud-panel]").forEach(function (p) {
          p.hidden = p.getAttribute("data-hud-panel") !== activeHudTab;
        });
      }

      queryAllHud("[data-hud-tab]").forEach(function (tabBtn) {
        tabBtn.addEventListener("click", function () {
          setHudTab(tabBtn.getAttribute("data-hud-tab"));
        });
      });

      syncHud = function () {
        var st = controller.getState();
        var curBg = document.body.getAttribute("data-bg") || "warm";
        var stats = st.stats || bridge.getStats();

        if (breedBtnLabel) {
          breedBtnLabel.textContent = st.breedName;
        }
        if (breedBadge) {
          breedBadge.textContent = st.breedName + " · " + st.sizeClass;
        }
        if (statsPill && stats) {
          statsPill.textContent =
            "今日 " + stats.todayKeystrokes + " 键 · " + stats.kpm + " KPM · 摸头 " + stats.headPats;
        }
        if (stKeys && stats) stKeys.textContent = String(stats.todayKeystrokes);
        if (stKpm && stats) stKpm.textContent = String(stats.kpm);
        if (stPeak && stats) stPeak.textContent = String(stats.peakKpm);
        if (stPats && stats) stPats.textContent = String(stats.headPats);
        if (stFrisbee && stats) stFrisbee.textContent = String(stats.frisbeeThrows);

        if (statusLine) {
          var moodLabel = st.mood && st.mood.active && st.mood.active !== "normal" ? (" · " + st.mood.active) : "";
          statusLine.textContent =
            st.interactionMode + moodLabel +
            (st.musicPlaying ? " · music" : "") + " · " +
            Math.round(st.fps) + "fps";
        }
        if (chkBubbles) chkBubbles.checked = st.options.showBubbles;
        if (chkMouseBubbles) chkMouseBubbles.checked = st.options.mouseClickBubbles;
        if (chkPeripherals) chkPeripherals.checked = st.options.showPeripherals;
        if (chkAutoPant) chkAutoPant.checked = st.options.idleAutoPant;
        if (chkMusic) chkMusic.checked = !!st.musicPlaying;
        if (chkReduced) chkReduced.checked = st.options.reducedMotion;
        if (chkFlip) chkFlip.checked = !!st.options.horizontalFlip;
        if (chkSticker) chkSticker.checked = !!st.options.stickerOutline;
        if (chkGreenScreen) chkGreenScreen.checked = !!st.options.greenScreen;
        if (chkHeadPat) chkHeadPat.checked = !!st.options.enableHeadPat;
        if (chkLift) chkLift.checked = !!st.options.enableLiftReaction;
        if (chkIdleNap) chkIdleNap.checked = !!st.options.enableIdleNap;
        if (chkFastMood) chkFastMood.checked = !!st.options.enableFastTypingMood;
        if (rngScale && document.activeElement !== rngScale) rngScale.value = st.options.scale.toFixed(2);
        if (lblScale) lblScale.textContent = st.options.scale.toFixed(2) + "×";
        var volPct = Math.round((st.options.soundVolume !== undefined ? st.options.soundVolume : 0.65) * 100);
        if (rngVolume && document.activeElement !== rngVolume) rngVolume.value = String(volPct);
        if (lblVolume) lblVolume.textContent = volPct + "%";

        var setActiveAttr = function (sel, attr, val) {
          var nodes = queryAllHud(sel);
          for (var i = 0; i < nodes.length; i++) {
            nodes[i].classList.toggle("active", nodes[i].getAttribute(attr) === val);
          }
        };
        setActiveAttr("[data-breed]", "data-breed", st.breed);
        setActiveAttr("[data-bg-btn]", "data-bg-btn", curBg);
        setActiveAttr("[data-demo]", "data-demo", controller.demoMode);
        setActiveAttr("[data-kb-theme]", "data-kb-theme", st.options.kbTheme);
        setActiveAttr("[data-rgb-mode]", "data-rgb-mode", st.options.rgbMode);
        setActiveAttr("[data-accessory]", "data-accessory", st.options.accessory);
        setActiveAttr("[data-sound-profile]", "data-sound-profile", st.options.soundProfile);
        setActiveAttr("[data-mood-demo]", "data-mood-demo", st.mood ? st.mood.demo : "auto");

        var mouthBtnVal =
          st.mouthOverride === "closed" ? "smile" :
          st.mouthOverride === "panting" ? "pant" : "auto";
        setActiveAttr("[data-mouth]", "data-mouth", mouthBtnVal);

        var eyeBtns = queryAllHud("[data-eye-scale]");
        for (var ei = 0; ei < eyeBtns.length; ei++) {
          var targetScale = parseFloat(eyeBtns[ei].getAttribute("data-eye-scale"));
          eyeBtns[ei].classList.toggle("active", Math.abs(targetScale - st.options.eyeScale) < 0.015);
        }

        var frisbeeOk = !frisbee || !!frisbee.frisbeeSupported;
        queryAllHud("[data-frisbee]").forEach(function (fb) {
          fb.disabled = !frisbeeOk;
          fb.title = frisbeeOk ? "" : "当前自定义皮肤未包含飞盘动作贴图";
        });
      };

      queryAllHud("[data-breed]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          bridge.setBreed(btn.getAttribute("data-breed"));
          setBreedPopoverOpen(false);
        });
      });

      queryAllHud("[data-bg-btn]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (controller.options.greenScreen) {
            bridge.setOptions({ greenScreen: false });
          }
          setPreviewBackground(btn.getAttribute("data-bg-btn"));
        });
      });

      queryAllHud("[data-demo]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          bridge.setDemoMode(btn.getAttribute("data-demo"));
        });
      });

      queryAllHud("[data-mouth]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          bridge.setMouthMode(btn.getAttribute("data-mouth"));
        });
      });

      queryAllHud("[data-eye-scale]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var nextScale = parseFloat(btn.getAttribute("data-eye-scale"));
          if (Number.isFinite(nextScale)) {
            bridge.setOptions({ eyeScale: nextScale });
          }
        });
      });

      queryAllHud("[data-frisbee]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var mode = btn.getAttribute("data-frisbee") || "auto";
          bridge.throwFrisbee({ mode: mode });
        });
      });

      queryAllHud("[data-kb-theme]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          bridge.setOptions({ kbTheme: btn.getAttribute("data-kb-theme") });
        });
      });

      queryAllHud("[data-rgb-mode]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          bridge.setOptions({ rgbMode: btn.getAttribute("data-rgb-mode") });
        });
      });

      queryAllHud("[data-accessory]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          bridge.setOptions({ accessory: btn.getAttribute("data-accessory") });
        });
      });

      queryAllHud("[data-sound-profile]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var prof = btn.getAttribute("data-sound-profile");
          bridge.setOptions({ soundProfile: prof });
          if (prof !== "off" && controller.audio && typeof controller.audio.playKey === "function") {
            controller.audio.playKey("KeyA");
          }
        });
      });

      queryAllHud("[data-mood-demo]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          bridge.setMoodDemo(btn.getAttribute("data-mood-demo"));
        });
      });

      if (btnLiftDemo) {
        btnLiftDemo.addEventListener("click", function () {
          bridge.setDragging(true, 360, -80);
          global.setTimeout(function () { bridge.setDragging(true, -320, -40); }, 240);
          global.setTimeout(function () { bridge.setDragging(false, 0, 0); }, 520);
        });
      }
      if (btnResetStats) {
        btnResetStats.addEventListener("click", function () {
          bridge.resetStats();
        });
      }

      if (chkBubbles) {
        chkBubbles.addEventListener("change", function () {
          bridge.setOptions({ showBubbles: chkBubbles.checked });
        });
      }
      if (chkMouseBubbles) {
        chkMouseBubbles.addEventListener("change", function () {
          bridge.setOptions({ mouseClickBubbles: chkMouseBubbles.checked });
        });
      }
      if (chkPeripherals) {
        chkPeripherals.addEventListener("change", function () {
          bridge.setOptions({ showPeripherals: chkPeripherals.checked });
        });
      }
      if (chkAutoPant) {
        chkAutoPant.addEventListener("change", function () {
          bridge.setOptions({ idleAutoPant: chkAutoPant.checked });
        });
      }
      if (chkMusic) {
        chkMusic.addEventListener("change", function () {
          bridge.setMusicPlaying(chkMusic.checked);
        });
      }
      if (chkReduced) {
        chkReduced.addEventListener("change", function () {
          bridge.setOptions({ reducedMotion: chkReduced.checked });
        });
      }
      if (chkFlip) {
        chkFlip.addEventListener("change", function () {
          bridge.setOptions({ horizontalFlip: chkFlip.checked });
        });
      }
      if (chkSticker) {
        chkSticker.addEventListener("change", function () {
          bridge.setOptions({ stickerOutline: chkSticker.checked });
        });
      }
      if (chkGreenScreen) {
        chkGreenScreen.addEventListener("change", function () {
          bridge.setOptions({ greenScreen: chkGreenScreen.checked });
        });
      }
      if (chkHeadPat) {
        chkHeadPat.addEventListener("change", function () {
          bridge.setOptions({ enableHeadPat: chkHeadPat.checked });
        });
      }
      if (chkLift) {
        chkLift.addEventListener("change", function () {
          bridge.setOptions({ enableLiftReaction: chkLift.checked });
        });
      }
      if (chkIdleNap) {
        chkIdleNap.addEventListener("change", function () {
          bridge.setOptions({ enableIdleNap: chkIdleNap.checked });
        });
      }
      if (chkFastMood) {
        chkFastMood.addEventListener("change", function () {
          bridge.setOptions({ enableFastTypingMood: chkFastMood.checked });
        });
      }
      if (rngVolume) {
        rngVolume.addEventListener("input", function () {
          var v = parseFloat(rngVolume.value) / 100;
          bridge.setOptions({ soundVolume: v });
        });
      }
      syncScaleHudLabel = function (s) {
        var val = Number.isFinite(Number(s)) ? Number(s) : controller.options.scale;
        if (lblScale) lblScale.textContent = val.toFixed(2) + "×";
        if (rngScale && document.activeElement !== rngScale) {
          rngScale.value = val.toFixed(2);
        }
      };

      if (rngScale) {
        rngScale.addEventListener("input", function () {
          bridge.setScale(parseFloat(rngScale.value));
        });
      }

      global.setInterval(syncHud, 240);
      syncHud();
    }

    // Prevent accidental drag ghosting or text selection on stage/native overlay
    document.addEventListener("dragstart", function (ev) {
      ev.preventDefault();
    });
    if (isNative) {
      document.addEventListener("selectstart", function (ev) {
        ev.preventDefault();
      });
      document.addEventListener("contextmenu", function (ev) {
        ev.preventDefault();
      });
    }

    // Standalone browser interactive input (disabled when hosted in native WKWebView)
    if (!isNative) {
      global.addEventListener("keydown", function (ev) {
        if (ev.repeat && Math.random() < 0.45) return;
        bridge.onKeyDown(ev.code, ev.key && ev.key.length === 1 && ev.key !== " " ? ev.key.toUpperCase() : undefined);
      });

      global.addEventListener("keyup", function (ev) {
        bridge.onKeyUp(ev.code);
      });

      var cachedStageRect = null;
      invalidateStageRect = function () { cachedStageRect = null; };
      global.addEventListener("resize", invalidateStageRect, { passive: true });
      global.addEventListener("scroll", invalidateStageRect, { passive: true });

      global.addEventListener("mousemove", function (ev) {
        if (controller.demoMode !== "live") return;
        if (!cachedStageRect || !cachedStageRect.width) {
          cachedStageRect = stageWrap.getBoundingClientRect();
        }
        var rect = cachedStageRect;
        // Match frozen Spec gaze origin anchor: (0.56, 0.28) of stage frame -> [-1, +1]
        var eyeX = rect.left + rect.width * 0.56;
        var eyeY = rect.top + rect.height * 0.28;
        var rx = Math.max(rect.width * 0.65, 220);
        var ry = Math.max(rect.height * 0.65, 200);
        var nx = clamp((ev.clientX - eyeX) / rx, -1.0, 1.0);
        var ny = clamp((ev.clientY - eyeY) / ry, -1.0, 1.0);
        bridge.onMouseMove(nx, ny);
      });

      global.addEventListener("mousedown", function (ev) {
        if (ev.target && ev.target.closest && (ev.target.closest("#preview-hud") || ev.target.closest("#pp-settings-modal") || ev.target.closest("#hud-breed-popover") || ev.target.closest(".svg-keycap") || ev.target.closest("#svg-mouse") || ev.target.closest(".desk-frisbee-hit"))) {
          return;
        }
        bridge.onMouseDown(ev.button);
      });

      global.addEventListener("mouseup", function (ev) {
        bridge.onMouseUp(ev.button);
      });
    }

    // Start live animation loop
    controller.start();

    // Send frozen Spec v1.0 cold-start ready handshake to macOS native WKWebView host
    if (hasNativeHandler) {
      try {
        global.webkit.messageHandlers.potepup.postMessage({
          type: "ready",
          version: "1.0",
          breeds: ns.BREED_ORDER.slice()
        });
      } catch (e) {
        console.error("[PotePup] Failed to post native ready handshake:", e);
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})(window);
