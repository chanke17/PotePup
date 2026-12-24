/* PotePup GPU WebGL Core Mesh Deformation Renderer
 * Single draw-call 36x36 static-topology triangular mesh with Vertex Shader Live2D-style
 * cubic-smoothstep neck warp, 2.5D head turn/pitch/roll, grounded-rump mouse lean & breathing.
 * - Premultiplied alpha (UNPACK_PREMULTIPLY_ALPHA_WEBGL + gl.blendFunc(ONE, ONE_MINUS_SRC_ALPHA))
 *   for razor-sharp transparent edges with zero black/white/green fringes on checkerboard or desktop.
 * - Per-breed GPU WebGLTexture caching (zero re-upload on hot breed switching).
 * - Uniform dirty-check skipping (< 1e-4) to avoid redundant GPU draws when stationary.
 * - Graceful 2D Canvas fallback when WebGL is unavailable.
 */
(function (global) {
  "use strict";

  var GRID_COLS = 36;
  var GRID_ROWS = 36;
  var DOG_SIZE = 416.0;
  var UNIFORM_EPS = 1e-4;

  var VERTEX_SHADER_SRC = [
    "precision highp float;",
    "attribute vec2 a_uv;",
    "varying vec2 v_uv;",
    "uniform float u_dogSize;",
    "uniform float u_zeroDeform;",
    "uniform vec2 u_neckY;",          // (yTop, yBot)
    "uniform vec2 u_neckPivot;",      // (np.x, np.y)
    "uniform vec2 u_bodyBase;",       // (bb.x, bb.y)
    "uniform vec2 u_bodyScale;",      // (bsx, bsy)
    "uniform vec2 u_bodyDelta;",      // (bodyDx, bodyDy)
    "uniform vec2 u_headTrans;",      // (headTx, headTy)
    "uniform float u_headRotRad;",
    "uniform float u_mouseLeanX;",
    "uniform float u_presetScale;",   // preset.proportions.bodyScale
    "uniform vec2 u_presetOffset;",   // preset.proportions.bodyOffset
    "uniform vec2 u_stageOffset;",    // (offX, offY)
    "uniform vec2 u_canvasSize;",     // (cw, ch) in logical stage px
    "void main() {",
    "  v_uv = a_uv;",
    "  float lx = a_uv.x * u_dogSize;",
    "  float ly = a_uv.y * u_dogSize;",
    "  float fx = lx;",
    "  float fy = ly;",
    "  if (u_zeroDeform < 0.5) {",
    "    float span = max(1.0, u_neckY.y - u_neckY.x);",
    "    float t = clamp((u_neckY.y - ly) / span, 0.0, 1.0);",
    "    float w = t * t * (3.0 - 2.0 * t);",
    "    float bWeight = 1.0 - w;",
    "    float lt = clamp((342.0 - ly) / 92.0, 0.0, 1.0);",
    "    float mlW = lt * lt * (3.0 - 2.0 * lt);",
    "    float mlX = u_mouseLeanX * mlW;",
    "    float bx = u_bodyBase.x + (lx - u_bodyBase.x) * (1.0 + (u_bodyScale.x - 1.0) * bWeight) + (u_bodyDelta.x + mlX) * bWeight;",
    "    float by = u_bodyBase.y + (ly - u_bodyBase.y) * (1.0 + (u_bodyScale.y - 1.0) * bWeight) + u_bodyDelta.y * bWeight;",
    "    float rotR = u_headRotRad * w;",
    "    float cosR = cos(rotR);",
    "    float sinR = sin(rotR);",
    "    float rx = bx - u_neckPivot.x;",
    "    float ry = by - u_neckPivot.y;",
    "    fx = u_neckPivot.x + rx * cosR - ry * sinR + (u_headTrans.x + mlX) * w;",
    "    fy = u_neckPivot.y + rx * sinR + ry * cosR + u_headTrans.y * w;",
    "  }",
    "  float sx = u_stageOffset.x + u_bodyBase.x + u_presetOffset.x + (fx - u_bodyBase.x) * u_presetScale;",
    "  float sy = u_stageOffset.y + u_bodyBase.y + u_presetOffset.y + (fy - u_bodyBase.y) * u_presetScale;",
    "  float ndcX = (sx / u_canvasSize.x) * 2.0 - 1.0;",
    "  float ndcY = 1.0 - (sy / u_canvasSize.y) * 2.0;",
    "  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);",
    "}"
  ].join("\n");

  var FRAGMENT_SHADER_SRC = [
    "precision mediump float;",
    "uniform sampler2D u_tex;",
    "varying vec2 v_uv;",
    "void main() {",
    "  vec4 c = texture2D(u_tex, v_uv);",
    "  if (c.a <= 0.002) discard;",
    "  gl_FragColor = c;",
    "}"
  ].join("\n");

  function compileShader(gl, type, source) {
    var sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  class CoreWebGLRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      this.ctx2d = null;
      this.isWebGL = false;
      this.program = null;
      this.vbo = null;
      this.ibo = null;
      this.indexCount = 0;
      this.loc = null;
      this.textures = {};
      this.contextLost = false;
      this.drawCount = 0;
      this.skipCount = 0;

      // Dirty-check state cache (no per-frame allocations)
      this._lastKey = "";
      this._lastCW = 0;
      this._lastCH = 0;
      this._lastPixelW = 0;
      this._lastPixelH = 0;
      this._lastFloats = new Float32Array(18);
      this._hasDrawn = false;

      if (this.canvas) {
        this._initContext();
      }
    }

    _initContext() {
      var opts = {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "high-performance"
      };
      var gl = null;
      try {
        gl = this.canvas.getContext("webgl", opts) || this.canvas.getContext("experimental-webgl", opts);
      } catch (e) {
        gl = null;
      }

      if (gl && this._initGLPipeline(gl)) {
        this.gl = gl;
        this.isWebGL = true;
        var self = this;
        this.canvas.addEventListener("webglcontextlost", function (ev) {
          ev.preventDefault();
          self.contextLost = true;
          self._hasDrawn = false;
        }, false);
        this.canvas.addEventListener("webglcontextrestored", function () {
          self.contextLost = false;
          self.textures = {};
          self._hasDrawn = false;
          self._initGLPipeline(self.gl);
        }, false);
      } else {
        this.gl = null;
        this.isWebGL = false;
        try {
          this.ctx2d = this.canvas.getContext("2d");
        } catch (e2) {
          this.ctx2d = null;
        }
      }
    }

    _initGLPipeline(gl) {
      var vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      var fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (!vs || !fs) return false;

      var prog = gl.createProgram();
      if (!prog) return false;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return false;
      }

      // Build static-topology 36x36 mesh VBO + IBO once
      var cols1 = GRID_COLS + 1;
      var rows1 = GRID_ROWS + 1;
      var verts = new Float32Array(cols1 * rows1 * 2);
      var vIdx = 0;
      for (var r = 0; r <= GRID_ROWS; r++) {
        var v = r / GRID_ROWS;
        for (var c = 0; c <= GRID_COLS; c++) {
          verts[vIdx++] = c / GRID_COLS;
          verts[vIdx++] = v;
        }
      }

      var indices = new Uint16Array(GRID_COLS * GRID_ROWS * 6);
      var iIdx = 0;
      for (var qr = 0; qr < GRID_ROWS; qr++) {
        for (var qc = 0; qc < GRID_COLS; qc++) {
          var i00 = qr * cols1 + qc;
          var i10 = i00 + 1;
          var i01 = i00 + cols1;
          var i11 = i01 + 1;
          indices[iIdx++] = i00;
          indices[iIdx++] = i10;
          indices[iIdx++] = i11;
          indices[iIdx++] = i00;
          indices[iIdx++] = i11;
          indices[iIdx++] = i01;
        }
      }

      var vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

      var ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

      var aUv = gl.getAttribLocation(prog, "a_uv");
      gl.useProgram(prog);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0.0, 0.0, 0.0, 0.0);

      var uTex = gl.getUniformLocation(prog, "u_tex");
      gl.uniform1i(uTex, 0);
      gl.uniform1f(gl.getUniformLocation(prog, "u_dogSize"), DOG_SIZE);

      this.program = prog;
      this.vbo = vbo;
      this.ibo = ibo;
      this.indexCount = indices.length;
      this.loc = {
        aUv: aUv,
        uZeroDeform: gl.getUniformLocation(prog, "u_zeroDeform"),
        uNeckY: gl.getUniformLocation(prog, "u_neckY"),
        uNeckPivot: gl.getUniformLocation(prog, "u_neckPivot"),
        uBodyBase: gl.getUniformLocation(prog, "u_bodyBase"),
        uBodyScale: gl.getUniformLocation(prog, "u_bodyScale"),
        uBodyDelta: gl.getUniformLocation(prog, "u_bodyDelta"),
        uHeadTrans: gl.getUniformLocation(prog, "u_headTrans"),
        uHeadRotRad: gl.getUniformLocation(prog, "u_headRotRad"),
        uMouseLeanX: gl.getUniformLocation(prog, "u_mouseLeanX"),
        uPresetScale: gl.getUniformLocation(prog, "u_presetScale"),
        uPresetOffset: gl.getUniformLocation(prog, "u_presetOffset"),
        uStageOffset: gl.getUniformLocation(prog, "u_stageOffset"),
        uCanvasSize: gl.getUniformLocation(prog, "u_canvasSize")
      };
      return true;
    }

    uploadTexture(key, img, forceReplace) {
      if (!this.isWebGL || !this.gl || this.contextLost) return null;
      if (!img || img.complete === false || !(img.naturalWidth || img.width)) return null;
      if (this.textures[key] && !forceReplace) return this.textures[key];
      if (this.textures[key] && forceReplace) {
        this.deleteTexture(key);
      }

      var gl = this.gl;
      var tex = gl.createTexture();
      if (!tex) return null;

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);

      this.textures[key] = tex;
      this._hasDrawn = false;
      return tex;
    }

    deleteTexture(key) {
      if (!key) return;
      var tex = this.textures[key];
      if (tex) {
        if (this.isWebGL && this.gl && !this.contextLost) {
          try { this.gl.deleteTexture(tex); } catch (e) {}
        }
        delete this.textures[key];
      }
      if (this._lastKey === key) {
        this._lastKey = "";
        this._hasDrawn = false;
      }
    }

    invalidate() {
      this._hasDrawn = false;
    }

    render(p) {
      if (!this.canvas) return false;
      var img = p.img;
      var cw = p.canvasW;
      var ch = p.canvasH;
      var pixelW = this.canvas.width;
      var pixelH = this.canvas.height;

      if (!img || img.complete === false || !(img.naturalWidth || img.width)) {
        if (this.isWebGL && this.gl && !this.contextLost) {
          this.gl.viewport(0, 0, pixelW, pixelH);
          this.gl.clear(this.gl.COLOR_BUFFER_BIT);
        } else if (this.ctx2d) {
          this.ctx2d.setTransform(1, 0, 0, 1, 0, 0);
          this.ctx2d.clearRect(0, 0, pixelW, pixelH);
        }
        this._hasDrawn = false;
        return false;
      }

      if (!this.isWebGL) {
        return this._render2DFallback(p);
      }
      if (this.contextLost || !this.gl || !this.program) return false;

      var texKey = p.texKey;
      var tex = this.textures[texKey] || this.uploadTexture(texKey, img);
      if (!tex) return false;

      var zd = p.zeroDeform ? 1.0 : 0.0;
      var lf = this._lastFloats;

      // Uniform dirty-check: skip redundant GPU draw when visual state changed < 1e-4
      if (
        this._hasDrawn &&
        this._lastKey === texKey &&
        this._lastCW === cw &&
        this._lastCH === ch &&
        this._lastPixelW === pixelW &&
        this._lastPixelH === pixelH &&
        Math.abs(lf[0] - zd) < UNIFORM_EPS &&
        Math.abs(lf[1] - p.yTop) < UNIFORM_EPS &&
        Math.abs(lf[2] - p.yBot) < UNIFORM_EPS &&
        Math.abs(lf[3] - p.npX) < UNIFORM_EPS &&
        Math.abs(lf[4] - p.npY) < UNIFORM_EPS &&
        Math.abs(lf[5] - p.bbX) < UNIFORM_EPS &&
        Math.abs(lf[6] - p.bbY) < UNIFORM_EPS &&
        Math.abs(lf[7] - p.bsx) < UNIFORM_EPS &&
        Math.abs(lf[8] - p.bsy) < UNIFORM_EPS &&
        Math.abs(lf[9] - p.bodyDx) < UNIFORM_EPS &&
        Math.abs(lf[10] - p.bodyDy) < UNIFORM_EPS &&
        Math.abs(lf[11] - p.headTx) < UNIFORM_EPS &&
        Math.abs(lf[12] - p.headTy) < UNIFORM_EPS &&
        Math.abs(lf[13] - p.headRotRad) < UNIFORM_EPS &&
        Math.abs(lf[14] - p.mouseLeanLocalX) < UNIFORM_EPS &&
        Math.abs(lf[15] - p.presetScale) < UNIFORM_EPS &&
        Math.abs(lf[16] - p.presetOffX) < UNIFORM_EPS &&
        Math.abs(lf[17] - p.presetOffY) < UNIFORM_EPS
      ) {
        this.skipCount++;
        return false;
      }

      var gl = this.gl;
      var loc = this.loc;

      if (this._lastPixelW !== pixelW || this._lastPixelH !== pixelH) {
        gl.viewport(0, 0, pixelW, pixelH);
      }

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);

      gl.uniform1f(loc.uZeroDeform, zd);
      gl.uniform2f(loc.uNeckY, p.yTop, p.yBot);
      gl.uniform2f(loc.uNeckPivot, p.npX, p.npY);
      gl.uniform2f(loc.uBodyBase, p.bbX, p.bbY);
      gl.uniform2f(loc.uBodyScale, p.bsx, p.bsy);
      gl.uniform2f(loc.uBodyDelta, p.bodyDx, p.bodyDy);
      gl.uniform2f(loc.uHeadTrans, p.headTx, p.headTy);
      gl.uniform1f(loc.uHeadRotRad, p.headRotRad);
      gl.uniform1f(loc.uMouseLeanX, p.mouseLeanLocalX);
      gl.uniform1f(loc.uPresetScale, p.presetScale);
      gl.uniform2f(loc.uPresetOffset, p.presetOffX, p.presetOffY);
      gl.uniform2f(loc.uStageOffset, p.stageOffX, p.stageOffY);
      gl.uniform2f(loc.uCanvasSize, cw, ch);

      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);

      this._lastKey = texKey;
      this._lastCW = cw;
      this._lastCH = ch;
      this._lastPixelW = pixelW;
      this._lastPixelH = pixelH;
      lf[0] = zd;
      lf[1] = p.yTop;
      lf[2] = p.yBot;
      lf[3] = p.npX;
      lf[4] = p.npY;
      lf[5] = p.bbX;
      lf[6] = p.bbY;
      lf[7] = p.bsx;
      lf[8] = p.bsy;
      lf[9] = p.bodyDx;
      lf[10] = p.bodyDy;
      lf[11] = p.headTx;
      lf[12] = p.headTy;
      lf[13] = p.headRotRad;
      lf[14] = p.mouseLeanLocalX;
      lf[15] = p.presetScale;
      lf[16] = p.presetOffX;
      lf[17] = p.presetOffY;
      this._hasDrawn = true;
      this.drawCount++;
      return true;
    }

    _render2DFallback(p) {
      var ctx = this.ctx2d;
      if (!ctx) return false;
      var pixelW = this.canvas.width;
      var pixelH = this.canvas.height;
      var scaleX = pixelW / p.canvasW;
      var scaleY = pixelH / p.canvasH;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pixelW, pixelH);
      ctx.save();
      ctx.scale(scaleX, scaleY);
      ctx.translate(p.stageOffX, p.stageOffY);
      if (Math.abs(p.presetScale - 1.0) > 0.0005 || Math.abs(p.presetOffX) > 0.01 || Math.abs(p.presetOffY) > 0.01) {
        ctx.translate(p.bbX + p.presetOffX, p.bbY + p.presetOffY);
        ctx.scale(p.presetScale, p.presetScale);
        ctx.translate(-p.bbX, -p.bbY);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      if (!p.zeroDeform) {
        ctx.translate(p.bbX + p.bodyDx, p.bbY + p.bodyDy);
        ctx.scale(p.bsx, p.bsy);
        ctx.translate(-p.bbX, -p.bbY);
      }
      ctx.drawImage(p.img, 0, 0, DOG_SIZE, DOG_SIZE);
      ctx.restore();
      this.drawCount++;
      return true;
    }

    getStats() {
      return {
        isWebGL: this.isWebGL,
        contextLost: this.contextLost,
        cachedTextures: Object.keys(this.textures).length,
        grid: GRID_COLS + "x" + GRID_ROWS,
        bufferWidth: this.canvas ? this.canvas.width : 0,
        bufferHeight: this.canvas ? this.canvas.height : 0,
        drawCount: this.drawCount,
        skipCount: this.skipCount
      };
    }
  }

  global.PotePup = global.PotePup || {};
  global.PotePup.CoreWebGLRenderer = CoreWebGLRenderer;
})(window);
