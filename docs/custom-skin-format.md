# PotePup 自定义皮肤包（`.potepup`）与键盘主题包（`.potepup-kb`）规范 v1

> 想把自己家的小狗画进 PotePup、或者给桌面换一套心仪的机械键盘配色？
> 这份规范面向社区画师、宠物主人和开发者，用 **3–4 张透明背景 PNG/WebP + 1 份 `manifest.json`** 就能在纯离线环境下安全导入自定义狗狗，或者用 **1 份轻量 JSON** 打造专属 `.potepup-kb` 机械键盘与小鼠主题。

---

## 一、核心设计原则与安全红线

PotePup 的皮肤包与键盘主题包采用 **100% 本地离线数据格式**（零代码执行、零外链请求）：

| 维度 | 限额 / 约束 | 说明 |
|---|---|---|
| **单张图片体积** | `<= 2 MB`（2,097,152 bytes） | 仅支持带透明通道的 **PNG**（RGBA / 灰阶+Alpha / `tRNS`）或 **WebP**（`VP8L` / `VP8X+ALPH`） |
| **整包总体积** | `<= 8 MB`（8,388,608 bytes） | 目录、单文件 JSON 与 ZIP 解压后总计均受此限制（防 ZIP 炸弹） |
| **最大图像尺寸** | `<= 2048 × 2048 px` | 推荐主画布 `416×416` 或 `1024×1024`，既清晰又省内存 |
| **`id` 命名规则** | `^[a-z0-9_-]{2,32}$` | 仅限小写字母、数字、下划线、短横线，且**禁止与内置 5 犬种冲突**（`golden`、`samoyed`、`husky`、`malamute`、`jack_russell`） |
| **路径安全** | 仅限安全相对路径 | 严禁 `..` 路径穿越、绝对路径（`/`、`C:\`）、反斜杠 `\`、符号链接（symlink） |
| **零外链 / 零脚本** | 严格拦截 | 任何字段均**严禁**出现 `http://`、`https://`、`ftp://`、`file://`、`//`、`javascript:`、`vbscript:`、`data:text/html`、`data:image/svg+xml`、`<script>`、内联事件属性（`onerror=` 等）或原型污染键（`__proto__`、`constructor`、`prototype`） |
| **颜色安全** | 严格色值白名单 | 所有颜色字段仅接受 `#RGB`、`#RRGGBB`、`#RRGGBBAA` 或 `rgba(r, g, b, a)`，杜绝 CSS 注入 |
| **版权合规** | 仅使用自有原创作品 | 请勿打包或分发任何受第三方版权保护的素材 |

---

## 二、画自家小狗只需要 3–4 张透明 PNG！

PotePup 的 2.5D 分层骨骼引擎把小狗拆成极简的 **3–4 层独立贴图**（前腿与表情由引擎基于你的调色板和锚点实时绘制，**不需要手绘 20 帧动画**！）：

```text
渲染层次（从后到前）：
  L1  tail       独立摇摆尾巴（藏在屁股后面）         ← 必填 transparent PNG/WebP
  L2  farLeg     远侧前腿（引擎按 palette 自动绘制）   ← 无需绘制！
  L3  core       主体躯干 + 无五官净脸头部（含脖颈软弯曲）← 必填 transparent PNG/WebP
  L4  nearLeg    近侧前腿（引擎按 palette 自动绘制）   ← 无需绘制！
  L5  earLeft    近侧（左）弹簧耳朵                    ← 可选（双耳/单耳均支持）
  L5  earRight   远侧（右）弹簧耳朵                    ← 可选（如单耳/折耳犬种可设为 null）
  L6  eyes/mouth 实时眨眼、看鼠标、吐舌哈气、戴耳机     ← 引擎根据 anchors/mouth 自动驱动！
```

### 2.1 画图小贴士（给画师与铲屎官）

1. **逻辑坐标系**：狗狗局部画布为 **`416 × 416`**（原点在左上角，头朝向右下方敲键盘，舞台总画布为 `540 × 472`，狗狗位于 `(18, 6)`）。
   - 你可以直接用 `416×416` 像素画，也可以用 `832×832` / `1024×1024`（2x–2.5x 高清）绘制——只要保证 `manifest.json` 里的锚点和 `placements` 按 **`416 × 416` 逻辑坐标**填写即可。
2. **`core.png` 净脸建议**：
   - 头部区域请保留底毛色、脸颊斑纹和头顶轮廓，**把眼睛、鼻子和嘴巴留白（填上周围毛色）**，因为引擎会在 `anchors.leftEye`、`anchors.rightEye`、`mouth` 位置叠加会眨眼、会盯鼠标、会吐舌头的动态五官。
   - 前腿同样留出胸口闭合轮廓，不要在 `core.png` 里画死两条拍键盘的前爪。
3. **`tail.png` 与 `earLeft.png` / `earRight.png`**：
   - 每张图只画该部件本身，背景**必须完全透明（RGBA）**。
   - 尾巴和耳朵的旋转中心由 `anchors.tailPivot`、`anchors.leftEarPivot`、`anchors.rightEarPivot` 决定；它们在 `416×416` 画面上的摆放矩形由 `placements` 决定。
   - 如果你家狗狗是「单侧折耳/单耳可见」风格（参考内置 `jack_russell`），只需把 `parts.earRight`、`anchors.rightEarPivot`、`placements.earRight` 设为 `null` 即可！
4. **可以直接基于空白模板改画**：
   - 打开 `examples/sample-skin-template/parts/` 下的 4 张透明占位线稿，按同布局重绘自家狗狗即可。

---

## 三、`.potepup` 皮肤包分发格式与 `manifest.json` Schema v1

### 3.1 两种兼容的分发形式

1. **文件夹 / `.potepup` ZIP 归档（推荐分享）**
   ```text
   my_shiba.potepup  （标准 ZIP，支持 Store 或 Deflate 压缩）
   ├── manifest.json       # 必须位于压缩包根目录
   └── parts/
       ├── core.png        # 必填：躯干+净脸头部（透明 PNG/WebP）
       ├── tail.png        # 必填：尾巴（透明 PNG/WebP）
       ├── earLeft.png     # 可选：左耳（透明 PNG/WebP）
       └── earRight.png    # 可选：右耳（透明 PNG/WebP）
   ```
   打包命令（请确保 `manifest.json` 在根层级，并剔除 `.DS_Store`）：
   ```bash
   cd my_shiba_dir
   zip -r ../my_shiba.potepup manifest.json parts/ -x "*.DS_Store"
   ```
2. **单文件 JSON Bundle（`.json` / `.potepup.json`）**
   - 直接将 `parts.core`、`parts.tail`、`parts.earLeft`、`parts.earRight` 写成内联 base64 Data URI：
     - `data:image/png;base64,...` 或 `data:image/webp;base64,...`
   - 拖入浏览器或桌面加载器即可零解压导入。

### 3.2 `manifest.json` 字段详解（100% 对齐 `breeds.js` + `breed_assets.js`）

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `schemaVersion` | `1` | 是 | 固定为整数 `1` |
| `packType` | `"skin"` | 否 | 建议显式声明为 `"skin"`，便于单文件拖入时自动识别 |
| `id` | `string` | 是 | 唯一 ID，匹配 `^[a-z0-9_-]{2,32}$`，不可与内置 5 犬种重名 |
| `name` | `string` | 是 | 显示名称（1–64 字符，例如 `"豆包柴犬"`） |
| `nameEn` / `author` / `version` / `license` / `description` | `string` | 否 | 展示元信息（严禁含 URL 或 HTML 标签） |
| `badgeColor` | `color` | 否 | 选犬角标主题色（严格 hex/rgba） |
| `sizeClass` | `"S" \| "M" \| "L"` | 是 | 体型分类 |
| `eyeStyle` | `"bean" \| "almond_whale"` | 是 | 眼型：`"bean"`（高光黑豆眼）或 `"almond_whale"`（杏仁斜视眼，支持眼白滞后微表情） |
| `components` | `object` | 否 | 视觉部件元信息（`earType`, `tailType`, `faceMaskType`, `chestFluffType`, `eyeStyle`, `browDots`） |
| `proportions` | `object` | 是 | 比例与可达半径：`bodyScale` (`0.4–1.8`), `headScale` (`0.5–1.8`), `pawWidthScale` (`0.5–1.8`), `fluffiness` (`0–1.5`), `maxReachNear` (`80–360`), `maxReachFar` (`80–360`)；可选 `bodyOffset`, `mouseOffset`, `legStrokeScale` |
| `anchors` | `object` | 是 | 骨骼锚点（详见下表） |
| `palette` | `object` | 是 | 14 个必填色值 + 可选 `eyeAccent`（驱动动态前腿、描边、舌头、口腔与眼睛） |
| `physics` | `object` | 是 | 弹簧物理参数：`earSpring`, `tail`, `head`, `personality` |
| `placements` | `object` | 是 | 独立部件在 `416×416` 坐标系中的贴图矩形：`tail`（必填）、`earLeft`（有图则必填）、`earRight`（有图则必填） |
| `neckWarp` | `{ yTop, yBot }` | 是 | WebGL 脖颈柔性变形带垂直区间（`0 <= yTop < yBot <= 416`） |
| `nearMaskY` | `[yStart, yEnd]` | 是 | 近侧肩部羽化遮罩垂直区间（`0 <= yStart < yEnd <= 416`），让前腿自然融入胸毛 |
| `mouth` | `object` | 是 | 微笑曲线与吐舌支点：`lx, ly, mx, my, rx, ry, tipX, tipY, tonguePivotX, tonguePivotY` + 3 色 `lipCoverColors` |
| `parts` | `object` | 是 | `{ core, tail, earLeft?, earRight? }`，相对路径或 base64 `image/png` / `image/webp` |
| `headphoneSpec` | `object` | 否 | 可选电竞耳机贴合参数（`uCenter`, `vCup`, `halfSpan`, `archV` 等，对齐 `HEADPHONE_SPECS`） |
| `frisbee` | `object` | 否 | 可选飞盘动作扩展位：`{ refWidth?: number, poses?: { [poseName]: pathOrDataUri } }`，每张图遵循同样的安全与尺寸校验 |

#### 锚点坐标系速查（`anchors`）

- **416×416 狗狗局部坐标**：
  - `tailPivot`: `{ x, y }` — 尾巴旋转轴（通常位于臀部后方，如 `{ x: 104, y: 290 }`）
  - `bodyBase`: `{ x, y }` — 身体缩放与呼吸支点（如 `{ x: 208, y: 356 }`）
  - `neckPivot`: `{ x, y }` — 2.5D 转头/点头旋转轴（如 `{ x: 280, y: 148 }`）
  - `nearShoulder` / `farShoulder`: `{ x, y }` — 近侧与远侧前腿肩关节
  - `leftEarPivot` / `rightEarPivot`: `{ x, y } | null` — 左右耳根支点（对应 `parts.ear*` 为 `null` 时可为 `null`）
  - `leftEye` / `rightEye`: `{ cx, cy, rx, ry, pupilR?, irisScaleX?, irisScaleY?, tiltDeg? }` — 双眼椭圆中心与半径
  - `muzzleAnchor`: `{ x, y, cy? }` — 鼻吻参考中心；可选 `noseGeom: { cx, cy, rx, ry }` 控制鼻子大小
- **540×472 舞台坐标**：
  - `nearRestStage` / `farRestStage`: `{ x, y }` — 待机时双爪轻搭在桌面/键盘前的静息点（参考 `{ x: 318, y: 377 }` 与 `{ x: 364, y: 349 }`）

> 完整可运行模板请直接查阅 [`examples/sample-skin-template/manifest.json`](../examples/sample-skin-template/manifest.json)。

---

## 四、`.potepup-kb` 键盘主题包规范 v1

`.potepup-kb`（或 `.json`）是纯 JSON 的轻量主题包，同时定制 **61 键 3D 机械键盘、RGB 默认背光模式、3D 无线小鼠与按键气泡**。

### 4.1 顶层结构

```json
{
  "schemaVersion": 1,
  "packType": "keyboard-theme",
  "id": "sunset_amber_kb",
  "name": "落日琥珀",
  "case": {
    "top": ["#FDE8D7", "#F7C9A8", "#EBA87D"],
    "wallLeft": ["#E49B70", "#CD7D53", "#B2633D"],
    "wallFront": ["#CC7A51", "#B05E38", "#8F4727"],
    "border": "#361D14",
    "feet": "#5A3324",
    "usbPort": "#452418"
  },
  "plate": {
    "fill": ["#381F1A", "#4A2A22", "#5D352B"],
    "border": "#2A1511"
  },
  "keycaps": {
    "alpha":  { "top": "#FFF6EC", "topLit": "#FFD485", "leftWall": "#EBC9B0", "frontWall": "#D6A787", "wallLit": "#E68D47", "legend": "#4A271B", "legendLit": "#2E150C", "hi": "rgba(255, 250, 244, 0.9)" },
    "mod":    { "top": "#F2B694", "topLit": "#FFBF69", "leftWall": "#D7926D", "frontWall": "#BC7552", "wallLit": "#DC7A35", "legend": "#3F1F15", "legendLit": "#29120A" },
    "space":  { "top": "#FBE5D3", "topLit": "#FFCC70", "leftWall": "#E3B89A", "frontWall": "#CC9875", "wallLit": "#E0883E", "legend": "#73422E", "legendLit": "#3D1D10" },
    "accent": { "top": "#E85D4A", "topLit": "#FF9770", "leftWall": "#C74333", "frontWall": "#A33124", "wallLit": "#E66A3C", "legend": "#FFF9F4", "legendLit": "#3B130B" }
  },
  "rgb": {
    "defaultMode": "breathe",
    "glowColor": "#FF8C42",
    "glowSecondary": "#FF5E5B",
    "brightness": 0.82,
    "speed": 1.1
  },
  "mouse": {
    "top": ["#FFF9F2", "#FCEADB", "#F3D3BC"],
    "skirt": ["#DEAF90", "#C59071", "#A67154"],
    "wheel": ["#FF9F68", "#E86446", "#B53C28"],
    "border": "#361D14",
    "aura": "rgba(255, 140, 66, 0.45)"
  }
}
```

### 4.2 字段说明

- **`case`（外壳与边框色）**：`top`（顶面渐变或单色）、`wallLeft`（左侧壁）、`wallFront`（前侧壁）、`border`（手绘墨线边框色）、可选 `feet` / `usbPort`。
- **`plate`（定位板底板色）**：`fill`（2–5 色渐变数组或单色）、可选 `border`。
- **`keycaps`（键帽与文字墨色）**：
  - `alpha`（常规字符键帽，必填）
  - `mod`（功能修饰键 Shift / Tab / Ctrl 等，必填）
  - `accent`（琥珀/强调键 Esc / Enter，必填）
  - `space`（空格键，可选，缺省继承 `alpha`）
  - 每组均包含 `top`、`topLit`（按下高亮）、`leftWall`、`frontWall`、`wallLit`、`legend`（常规文字墨色）、`legendLit`（按下文字墨色）及可选高光 `hi`。
- **`rgb`（RGB 跑马灯默认模式）**：
  - `defaultMode`：`"off" | "static" | "breathe" | "wave" | "reactive" | "rainbow"`
  - `glowColor`（主背光色）、可选 `glowSecondary`（副背光色）、`brightness`（`0–1`）、`speed`（`0.1–5`）。
- **`mouse`（3D 无线小鼠配色）**：`top`（背壳）、`skirt`（侧裙）、`wheel`（滚轮）、`border`（描边）、可选 `aura`（点击光晕）。
- **`bubbles`（可选按键气泡配色）**：`alpha` / `mod` / `accent` / `mouse`。
- **颜色防注入校验**：所有颜色值必须严格符合 `#RGB` / `#RRGGBB` / `#RRGGBBAA` 或 `rgba(r, g, b, a)`，任何分号、函数调用（`url(...)`、`expression(...)`、`var(...)`）或越界数值都会被立即拒绝。

> 现成示例见 [`examples/sample-skin-template/sunset-kb.json`](../examples/sample-skin-template/sunset-kb.json) 与 [`examples/sample-skin-template/cyber-mint-kb.json`](../examples/sample-skin-template/cyber-mint-kb.json)。

---

## 五、本地校验工具与离线拖拽导入 API

### 5.1 使用零依赖 CLI 校验器

在发布或导入前，建议先用自带校验脚本一键体检（无需 `npm install`）：

```bash
# 校验解包目录
node tools/potepup-skin-validator/validate.mjs examples/sample-skin-template

# 校验 .potepup ZIP 归档或单文件 JSON / .potepup-kb
node tools/potepup-skin-validator/validate.mjs my_pup.potepup examples/sample-skin-template/sunset-kb.json

# 输出结构化 JSON 报告（便于 CI 或工坊脚本集成）
node tools/potepup-skin-validator/validate.mjs --json examples/sample-skin-template
```

### 5.2 渲染层离线加载器 `window.PotePupSkinLoader`

`app/renderer/js/skin_pack_loader.js` 为独立零依赖模块，可通过 `<script src="js/skin_pack_loader.js"></script>` 直接引入（完全离线，不操作 `innerHTML`，不发起任何网络请求）：

- `validateSkinPack(pack)`：校验皮肤包 schema、锚点、PNG/WebP 魔数与透明通道、尺寸、体积及 XSS/外链拦截。
- `validateKbThemePack(pack)`：校验键盘主题包 schema 与防 CSS 注入颜色。
- `parseDroppedFiles(fileList)`：解析用户拖入的单文件 JSON、`.potepup-kb`、`.potepup` ZIP，或多选的 `manifest.json` + PNG/WebP 文件列表。
- `saveCustomPack(pack)` / `listCustomPacks(kind?)` / `removeCustomPack(id, kind?)`：在独立 `localStorage` 命名空间（`potepup_custom_v1:*`）中持久化，内置 4 MB 容量上限、数量上限与 `QuotaExceededError` 保护。
- `attachDropZone(el, callbacks)`：挂载拖拽热区（`onDragStateChange`、`onImportStart`、`onSkinPack`、`onKbThemePack`、`onError`），返回 `detach()` 清理函数。
- `toRuntimeBreed(pack)`：将校验通过的皮肤包转换为与 `PotePup.BREEDS` / `PotePup.BREED_ASSETS` 1:1 对齐的运行时结构。
