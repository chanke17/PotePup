# PotePup Workshop MCP Server (`potepup-workshop-mcp`)

> 零第三方依赖的 Node.js (20+) stdio MCP Server —— 让 **Claude Desktop、Cursor、Codex、Antigravity、Cline** 等 AI Agent 直接调用 PotePup 皮肤工坊工具，根据你发的一张狗狗照片或 4 件透明 PNG 拆件，一键生成并通过安全校验的离线 `.potepup` 桌宠皮肤包与 `.potepup-kb` 机械键盘主题。
>
> Zero-dependency Node.js (20+) stdio MCP Server so AI Agents can turn a photo of your dog (or 4 transparent PNG sprites) into a validated, 100% offline `.potepup` desktop pet pack or `.potepup-kb` mechanical keyboard theme.

---

## 快速接入 / Quick Setup

只需本机已安装 **Node.js 20+**，无需 `npm install`。将 `<path-to-PotePup>` 替换为你 clone 本仓库的实际路径即可。

### 1. Claude Desktop / Cursor / Cline (`mcpServers` JSON)

- **Claude Desktop**: `claude_desktop_config.json`
- **Cursor**: `.cursor/mcp.json` 或全局 MCP 设置
- **Antigravity / Cline**: MCP Servers 配置文件

```json
{
  "mcpServers": {
    "potepup-workshop": {
      "command": "node",
      "args": ["<path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs"]
    }
  }
}
```

### 2. Codex CLI (`codex mcp add`)

```bash
codex mcp add potepup-workshop -- node <path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs
```

或在 `~/.codex/config.toml` 中添加：

```toml
[mcp_servers.potepup-workshop]
command = "node"
args = ["<path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs"]
```

---

## 发给 AI Agent 的开箱提示词 / Ready-to-Use Prompt

把你家狗狗的照片发给支持 MCP 的 Agent，然后发送：

> 请调用 `potepup-workshop` MCP 里的 `dog_photo_to_potepup` 工作流，先看 `list_builtin_bases` 和 `get_split_template`，按这张照片里我家狗狗的耳型、毛色分区、口鼻与眼睛颜色（如有生图能力也可以生成 `core / tail / earLeft / earRight` 4 张透明 PNG），调用 `create_custom_dog_skin` 生成 `.potepup` 桌宠包，再用 `validate_skin_pack` 校验通过，最后告诉我怎么拖进 PotePup 安装。

English version:

> Use the `potepup-workshop` MCP server (`dog_photo_to_potepup` prompt). Inspect `list_builtin_bases` and `get_split_template`, match my dog's photo (ear silhouette, eye style, iris color, coat & 14-zone `diyZones` markings — or generate 4 clean transparent PNG parts), build a `.potepup` pack with `create_custom_dog_skin`, verify `[PASS]` via `validate_skin_pack`, and give me drag-and-drop install steps.

---

## 提供的工具、资源与 Prompt / Exposed Capabilities

### Tools (6)

| Tool | 说明 / Description |
|---|---|
| `list_builtin_bases` | 动态读取 `golden`、`samoyed`、`shepherd`、`husky`、`malamute`、`jack_russell`（别名 `jack`）的体型、眼型、锚点与内置 `diyZones` 配方 |
| `get_split_template` | 返回 416×416 逻辑坐标系、`core / tail / earLeft / earRight` 透明 PNG 拆件规范、锚点与定制生图 Prompt（并提醒切勿用 `husky` 作为花色犬种的图生图底图） |
| `create_custom_dog_skin` | 自动打包真实 `.potepup` ZIP（支持自定义 4 张透明 PNG 或直接克隆内置底图 + 14 分区 `diyZones` / 眼型 / 调色板），并自动运行 `validate.mjs` 校验 |
| `create_keyboard_theme` | 根据机壳、定位板、键帽、强调键与字符色生成并校验 `.potepup-kb` 机械键盘 & 3D 鼠标主题 |
| `validate_skin_pack` | 调用零依赖安全校验器 `tools/potepup-skin-validator/validate.mjs` 验证 `.potepup` / `.potepup-kb` |
| `get_install_instructions` | 返回 macOS、Windows、Linux、统信 UOS 的拖拽离线导入步骤与在线工坊地址 |

### Resources (2) & Prompts (1)

- `potepup://docs/split-guide` — 官方 4 件套拆件与皮肤包规范文档（Markdown）
- `potepup://breeds/builtin` — 内置犬种与 `diyZones` 配方实时 JSON 目录
- `dog_photo_to_potepup` — 照片转 `.potepup` 桌宠完整多模态引导 Prompt

---

## 运行自测 / Run Tests

```bash
node --test tools/potepup-workshop-mcp/server.test.mjs
```

所有生成的 `.potepup` / `.potepup-kb` 均 100% 本地离线生成，严禁路径穿越、外链 URL、SVG/脚本注入，并强制通过 `tools/potepup-skin-validator/validate.mjs`。
