# PotePup 自定义皮肤与键盘主题示例包

本目录提供 1 套零版权负担的空白自家狗狗起步模板与 2 套键盘主题示例，方便你直接复制修改、校验并打包。

## 文件清单

- `manifest.json`：自家小狗 `.potepup` v1 清单模板（`id: "my_pup_template"`），完整对齐 `breeds.js` 与 `breed_assets.js` 字段。
- `parts/core.png`、`parts/tail.png`、`parts/earLeft.png`、`parts/earRight.png`：纯几何线条绘制的 416×416 透明 RGBA 占位线稿（仅标示参考锚点与绘制区域，你可以直接在 Procreate / Photoshop / Aseprite 中按同尺寸重绘自家狗狗）。
- `sunset-kb.json`：暖橙「落日琥珀」`.potepup-kb` 键盘+鼠标主题示例。
- `cyber-mint-kb.json`：深灰薄荷「赛博薄荷」`.potepup-kb` 键盘+鼠标主题示例。

## 快速校验与打包

在仓库根目录执行：

```bash
# 校验整个空白皮肤模板目录 + 两套键盘主题
node tools/potepup-skin-validator/validate.mjs \
  examples/sample-skin-template \
  examples/sample-skin-template/sunset-kb.json \
  examples/sample-skin-template/cyber-mint-kb.json
```

替换完 `parts/*.png` 并修改 `manifest.json` 里的 `id`、`name`、`palette` 和 `anchors` 后，将 `manifest.json` 与 `parts/` 一起打包成 `.potepup` ZIP（根目录直接放 `manifest.json`）：

```bash
cd examples/sample-skin-template
zip -r my_pup.potepup manifest.json parts/ -x "*.DS_Store"
```

完整字段说明、锚点坐标系与安全红线请阅读 `docs/custom-skin-format.md`。
