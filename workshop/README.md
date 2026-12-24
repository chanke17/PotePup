# PotePup Workshop · 离线可视化皮肤与键盘工坊

PotePup Workshop 是 100% 离线、零外部 CDN 依赖的可视化创作工坊，直接复用 PotePup 真实 WebGL + SVG + 3D 外设渲染引擎，确保工坊预览与桌面端像素级一致。支持双击 `workshop/index.html`（`file://` 直开）或任意静态 HTTP 服务运行。

## 三大核心模块

1. **🐾 狗狗皮肤工坊（`.potepup` 可视化编辑器 + 全身色块与 2.5D 嘴筒 DIY）**
   - **起点模板与无损回炉**：一键克隆 5 大内置犬种骨架或空白模板；支持拖拽/打开已有 `.potepup`（ZIP）与 `.potepup.json` 回炉编辑，完整恢复全部 `diyZones` 参数。
   - **🎨 全身色块与 2.5D 嘴筒 DIY（Body Zones & 2.5D Snout DIY）**：
     - **2.5D 伪立体嘴筒 / 口套（`muzzle`）**：支持 `soft_mask`（德牧渐变黑口套）、`snout_patch`（立体圆吻块）、`bridge_mask`（连鼻梁面罩），可调口套主色、鼻梁立体高光色、水彩边缘柔化度、`parallax` 转头视差前突倍率与微笑唇罩色自动同步（`syncLipCover`），并支持直接在 `416×416` 校准画布拖拽橙色手柄调节嘴筒位置与半径。
     - **面部特征、全身 9 区毛色与四肢袜套**：内置四眼豆眉/弧眉（`brows`）、脸颊腮红/色斑（`cheeks`）、左右鸳鸯异色瞳（`eyes`）、前爪袜套/白手套/黑爪尖（`pawSocks`）以及保留手绘墨线与水彩明暗层次的 9 大解剖毛色分区（`crown`、`faceBase`、`backSaddle`、`chestBelly`、`hindLeg`、`earsOuter`、`earsInner`、`tailBase`、`tailTip`）。
     - **一键花色配方与无损导出**：内置「德牧黑口套·铁包金」「柯基/柴犬白嘴套·白手套」「冰蓝鸳鸯眼·烟灰挑染」与一键无损重置；导出 `.potepup` / `.potepup.json` 时自动将激活毛色烘焙入部件 PNG（`furZonesBaked: true`）并写入完整 `manifest.diyZones` 元数据。
   - **4 部件透明 PNG 管理与 416×416 锚点校准画布**：独立管理 `core`、`tail`、`earLeft`、`earRight`，支持拖拽彩色手柄校准五官、耳尾肩爪、`neckWarp`、`nearMaskY`、2.5D 嘴筒与耳机对齐辅助线（`|Δθ| = 0.00°`）。
   - **60FPS 实时互动舞台与零依赖导出**：内置打字、握鼠、戴电竞耳机、摸头眯眼、打哈欠/趴睡快捷测试，实时调用 `PotePupSkinLoader.validateSkinPack` 安全校验并纯前端打包导出。

2. **⌨️ 机械键盘主题工坊（`.potepup-kb` 可视化配色器）**
   - 覆盖外壳（顶面/左壁/前壁/边框/脚垫）、定位板、字母/修饰/强调键帽、3D 无线鼠标与默认 RGB 灯效（`off` / `breathe` / `rainbow` + 呼吸主色）。
   - 右侧 60FPS 舞台实时预览小狗在新配色键盘上敲键发亮，通过 `validateKbThemePack` 校验后一键导出 `.potepup-kb`。

3. **✨ 预设模板画廊（Starter Gallery）**
   - 内置 3 款 100% 本地 Canvas 色调重映射合成的原创衍生狗狗皮肤（`caramel_pup` 焦糖奶茶修勾、`mocha_cloud` 奶油摩卡云朵、`cinnamon_fox` 肉桂雪霜犬）及 3 款精品机械键盘主题（`cyber_mint_kb` 赛博薄荷、`sunset_amber_kb` 落日琥珀、`obsidian_gold_kb` 暗夜黑金）。
   - 每张卡片均支持「载入工坊微调」或「一键下载」直接拖入 PotePup 桌面端换肤。

## 快速开始与校验

```bash
# 方式 1：本地直接用浏览器打开（无需联网或服务器）
open workshop/index.html

# 方式 2：使用 CLI 校验导出的皮肤包或键盘主题包
node tools/potepup-skin-validator/validate.mjs my_skin.potepup
node tools/potepup-skin-validator/validate.mjs my_theme.potepup-kb

# 运行端到端自动化验证（测试 http:// + file:// + 导出包 CLI 校验 + 4 张高清截图）
node scripts/verify_workshop.mjs
```
