import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const SERVER_PATH = path.join(__dirname, "server.mjs");

class StdioMcpClient {
  constructor() {
    this.proc = null;
    this.nextId = 1;
    this.pending = new Map();
    this.stderrChunks = [];
    this.rawStdoutLines = [];
  }

  start() {
    this.proc = spawn(process.execPath, [SERVER_PATH], {
      cwd: REPO_ROOT,
      stdio: ["pipe", "pipe", "pipe"]
    });

    this.proc.stderr.on("data", (chunk) => {
      this.stderrChunks.push(chunk.toString("utf8"));
    });

    const rl = readline.createInterface({
      input: this.proc.stdout,
      crlfDelay: Infinity
    });

    rl.on("line", (line) => {
      if (!line.trim()) return;
      this.rawStdoutLines.push(line);
      const msg = JSON.parse(line);
      if (msg.id !== undefined && msg.id !== null && this.pending.has(msg.id)) {
        const { resolve } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        resolve(msg);
      }
    });
  }

  request(method, params = undefined) {
    const id = this.nextId++;
    const payload = { jsonrpc: "2.0", id, method };
    if (params !== undefined) payload.params = params;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout waiting for JSON-RPC response to ${method} (id=${id})`));
      }, 15000);
      this.pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        }
      });
      this.proc.stdin.write(JSON.stringify(payload) + "\n");
    });
  }

  notify(method, params = undefined) {
    const payload = { jsonrpc: "2.0", method };
    if (params !== undefined) payload.params = params;
    this.proc.stdin.write(JSON.stringify(payload) + "\n");
  }

  async callTool(name, args = {}) {
    const res = await this.request("tools/call", { name, arguments: args });
    assert.equal(res.error, undefined, `Unexpected JSON-RPC error for tool ${name}: ${JSON.stringify(res.error)}`);
    assert.ok(res.result && Array.isArray(res.result.content) && res.result.content.length >= 1);
    const parsed = JSON.parse(res.result.content[0].text);
    return { raw: res.result, data: parsed };
  }

  async stop() {
    if (!this.proc) return;
    this.proc.stdin.end();
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.proc.kill("SIGKILL");
        resolve();
      }, 3000);
      this.proc.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}

describe("potepup-workshop-mcp stdio JSON-RPC 2.0 server", () => {
  let client;
  let tmpDir;
  let createdSkinPath;
  let createdKbPath;

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "potepup-mcp-test-"));
    client = new StdioMcpClient();
    client.start();
  });

  after(async () => {
    await client.stop();
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("completes MCP initialize handshake, notifications/initialized, and ping", async () => {
    const init = await client.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "potepup-test-harness", version: "1.0.0" }
    });

    assert.equal(init.jsonrpc, "2.0");
    assert.equal(init.result.protocolVersion, "2024-11-05");
    assert.deepEqual(init.result.serverInfo, { name: "potepup-workshop-mcp", version: "0.2.0" });
    assert.ok(init.result.capabilities.tools);
    assert.ok(init.result.capabilities.resources);
    assert.ok(init.result.capabilities.prompts);

    client.notify("notifications/initialized");
    const pong = await client.request("ping");
    assert.deepEqual(pong.result, {});
  });

  it("lists all 6 Workshop MCP tools", async () => {
    const res = await client.request("tools/list");
    const names = res.result.tools.map((t) => t.name);
    assert.deepEqual(names, [
      "list_builtin_bases",
      "get_split_template",
      "create_custom_dog_skin",
      "create_keyboard_theme",
      "validate_skin_pack",
      "get_install_instructions"
    ]);
  });

  it("lists all built-in dog bases and curated DIY recipes via list_builtin_bases", async () => {
    const { raw, data } = await client.callTool("list_builtin_bases");
    assert.equal(raw.isError, false);
    assert.equal(data.count, 6);
    const ids = data.bases.map((b) => b.id);
    for (const expected of ["golden", "samoyed", "shepherd", "husky", "malamute", "jack_russell"]) {
      assert.ok(ids.includes(expected), `Missing built-in base ${expected}`);
    }
    const shepherd = data.bases.find((b) => b.id === "shepherd");
    assert.equal(shepherd.size, "L");
    assert.equal(shepherd.eyeStyle, "almond");
    assert.ok(shepherd.irisColor);
    assert.ok(Array.isArray(data.diyZoneRecipes) && data.diyZoneRecipes.length >= 3);
  });

  it("returns 4-part split template, husky img2img warning, and jack alias resolution", async () => {
    const { data: goldenTpl } = await client.callTool("get_split_template", {
      baseBreed: "golden",
      dogDescription: "fluffy apricot poodle with cream muzzle"
    });
    assert.equal(goldenTpl.baseBreed, "golden");
    assert.equal(goldenTpl.canvasContract.logicalSize, "416x416");
    assert.ok(goldenTpl.warnings.some((w) => /husky/i.test(w)));
    assert.match(goldenTpl.imageGenPromptTemplate.core, /apricot poodle/);

    const { data: jackTpl } = await client.callTool("get_split_template", { baseBreed: "jack" });
    assert.equal(jackTpl.baseBreed, "jack_russell");
    assert.equal(jackTpl.placements.earRight, null);
  });

  it("creates and validates a real .potepup ZIP pack from built-in base + diyZones", async () => {
    createdSkinPath = path.join(tmpDir, "milktea_corgi.potepup");
    const { raw, data } = await client.callTool("create_custom_dog_skin", {
      id: "milktea_corgi",
      nameZh: "奶茶柯基",
      nameEn: "Milk-Tea Corgi",
      baseBreed: "samoyed",
      size: "M",
      eyeStyle: "almond",
      irisColor: "#7A421A",
      ink: "#4A2E1B",
      legPrimary: "#E59856",
      legShade: "#CC7E3F",
      diyZones: {
        enabled: true,
        muzzle: {
          style: "snout_patch",
          color: "#FFFDF9",
          bridgeColor: "#FFF5E8",
          opacity: 0.94,
          rx: 28,
          ry: 22,
          offsetX: 1,
          offsetY: 4,
          feather: 0.36,
          parallax: 1.18,
          syncLipCover: true
        },
        pawSocks: { enabled: true, color: "#FFFDF9", length: 0.38 },
        furZones: {
          crown: { enabled: true, color: "#DF8B49", strength: 0.82 },
          chestBelly: { enabled: true, color: "#FFFDF8", strength: 0.92 }
        }
      },
      outputPath: createdSkinPath
    });

    assert.equal(raw.isError, false);
    assert.equal(data.ok, true);
    assert.ok(fs.existsSync(createdSkinPath));
    const buf = fs.readFileSync(createdSkinPath);
    assert.equal(buf.readUInt32LE(0), 0x04034b50, "Output .potepup must be a genuine ZIP archive");
    assert.match(data.validationSummary, /\[PASS\] \(skin\)/);
    assert.equal(data.validationErrors.length, 0);
  });

  it("supports custom 4-part PNG paths and rejects directory traversal outputPath", async () => {
    const shepherdDir = path.join(REPO_ROOT, "app", "renderer", "assets", "pets", "shepherd");
    const customPngPack = path.join(tmpDir, "custom_k9.potepup");
    const { raw, data } = await client.callTool("create_custom_dog_skin", {
      id: "custom_k9",
      nameZh: "自定义警犬德牧",
      nameEn: "Custom K9 Shepherd",
      baseBreed: "shepherd",
      size: "L",
      eyeStyle: "almond",
      irisColor: "#6E3714",
      parts: {
        corePath: path.join(shepherdDir, "core.png"),
        tailPath: path.join(shepherdDir, "tail.png"),
        earLeftPath: path.join(shepherdDir, "earLeft.png"),
        earRightPath: path.join(shepherdDir, "earRight.png")
      },
      outputPath: customPngPack
    });
    assert.equal(raw.isError, false);
    assert.equal(data.ok, true);
    assert.match(data.validationSummary, /\[PASS\] \(skin\)/);

    const traversalRes = await client.callTool("create_custom_dog_skin", {
      id: "bad_path_dog",
      nameZh: "越界测试",
      outputPath: "../../outside_workspace.potepup"
    });
    assert.equal(traversalRes.raw.isError, true);
    assert.equal(traversalRes.data.ok, false);
    assert.match(traversalRes.data.error, /traversal|outside/i);
  });

  it("creates and validates a real .potepup-kb keyboard theme pack", async () => {
    createdKbPath = path.join(tmpDir, "matcha_cream_kb.potepup-kb");
    const { raw, data } = await client.callTool("create_keyboard_theme", {
      id: "matcha_cream_kb",
      nameZh: "抹茶奶油键盘",
      nameEn: "Matcha Cream",
      caseColor: "#E9F0DF",
      plateColor: "#3D4F38",
      keyColor: "#FAFDF5",
      accentColor: "#6FA35D",
      legendColor: "#263622",
      rgbMode: "breathe",
      outputPath: createdKbPath
    });

    assert.equal(raw.isError, false);
    assert.equal(data.ok, true);
    assert.ok(fs.existsSync(createdKbPath));
    assert.match(data.validationSummary, /\[PASS\] \(kb\)/);
  });

  it("validates generated .potepup and .potepup-kb via validate_skin_pack", async () => {
    const skinVal = await client.callTool("validate_skin_pack", { path: createdSkinPath });
    assert.equal(skinVal.data.valid, true);
    assert.equal(skinVal.data.kind, "skin");
    assert.match(skinVal.data.output, /\[PASS\]/);
    assert.equal(skinVal.data.errors.length, 0);

    const kbVal = await client.callTool("validate_skin_pack", { path: createdKbPath });
    assert.equal(kbVal.data.valid, true);
    assert.equal(kbVal.data.kind, "kb");
    assert.match(kbVal.data.output, /\[PASS\]/);
    assert.equal(kbVal.data.errors.length, 0);
  });

  it("returns install instructions, resources, and dog_photo_to_potepup prompt", async () => {
    const { data: inst } = await client.callTool("get_install_instructions", { platform: "all" });
    assert.equal(inst.workshopUrl, "https://chanke17.github.io/PotePup/workshop/");
    assert.ok(inst.platforms.macos && inst.platforms.windows && inst.platforms.linux && inst.platforms.uos);

    const resList = await client.request("resources/list");
    const uris = resList.result.resources.map((r) => r.uri);
    assert.deepEqual(uris, ["potepup://docs/split-guide", "potepup://breeds/builtin"]);

    const docRes = await client.request("resources/read", { uri: "potepup://docs/split-guide" });
    assert.match(docRes.result.contents[0].text, /potepup/i);

    const breedsRes = await client.request("resources/read", { uri: "potepup://breeds/builtin" });
    const breedsJson = JSON.parse(breedsRes.result.contents[0].text);
    assert.equal(breedsJson.count, 6);

    const promptList = await client.request("prompts/list");
    assert.equal(promptList.result.prompts[0].name, "dog_photo_to_potepup");

    const promptRes = await client.request("prompts/get", {
      name: "dog_photo_to_potepup",
      arguments: { dogDescription: "black and tan shiba with white socks", baseBreed: "samoyed" }
    });
    const promptText = promptRes.result.messages[0].content.text;
    assert.match(promptText, /create_custom_dog_skin/);
    assert.match(promptText, /validate_skin_pack/);
    assert.match(promptText, /black and tan shiba/);

    // Verify stdout never received non-JSON noise
    for (const line of client.rawStdoutLines) {
      assert.doesNotThrow(() => JSON.parse(line), "Every stdout line must be valid JSON-RPC");
    }
  });
});
