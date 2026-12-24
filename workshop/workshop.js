/* PotePup Workshop — 100% Offline Visual Skin (.potepup) & Keyboard Theme (.potepup-kb) Studio
 * Zero external CDN dependencies · Works identically offline & over static HTTP
 */
(function (global) {
"use strict";
const DOG_X=18,DOG_Y=6,DOG_SIZE=416,LIVE_SKIN="__ws_live",LIVE_KB="__ws_kb_live",SVG_NS="http://www.w3.org/2000/svg";
const $=(id)=>document.getElementById(id),$$=(s)=>document.querySelectorAll(s);
const clamp=(v,lo,hi)=>(v<lo?lo:v>hi?hi:v);
const clampB=(v)=>Math.max(0,Math.min(255,Math.round(v)));
const r2=(v)=>Math.round(v*100)/100;
const r1=(v)=>Math.round(v*10)/10;
const clone=(o)=>JSON.parse(JSON.stringify(o));
function el(tag,cls,text,parent) {
const n=document.createElement(tag);
if (cls) n.className=cls;
if (text!==undefined&&text!==null) n.textContent=String(text);
if (parent) parent.appendChild(n);
return n;
}
function svgEl(tag,attrs,parent) {
const n=document.createElementNS(SVG_NS,tag);
if (attrs) Object.keys(attrs).forEach((k)=>n.setAttribute(k,String(attrs[k])));
if (parent) parent.appendChild(n);
return n;
}
const DEFAULT_NOSE={
golden:{ cx:303.2,cy:87.2,rx:11.4,ry:9.2 },
samoyed:{ cx:299.5,cy:99.0,rx:10.8,ry:8.8 },
husky:{ cx:306.2,cy:112.1,rx:10.4,ry:8.2 },
malamute:{ cx:303.8,cy:109.5,rx:12.1,ry:9.3 },
jack_russell:{ cx:334.0,cy:99.2,rx:14.2,ry:10.6 },
shepherd:{ cx:332.6,cy:124.6,rx:9.8,ry:7.5 }
};
const CLONE_META={
golden:["my_golden","我的金毛修勾","My Golden Pup"],
samoyed:["my_samoyed","我的萨摩耶","My Samoyed Pup"],
husky:["my_husky","我的哈士奇","My Husky Pup"],
malamute:["my_malamute","我的阿拉斯加","My Malamute Pup"],
jack_russell:["my_daoge","我的刀哥修勾","My Terrier Pup"],
shepherd:["my_shepherd","我的铁包金德牧","My German Shepherd"]
};
const I18N_ROWS=[
["offlineBadge","100% 离线工坊","100% OFFLINE STUDIO"],
["tabDog","狗狗皮肤工坊","Dog Skin Studio"],
["tabKb","机械键盘工坊","Keyboard Studio"],
["tabGallery","预设模板画廊","Starter Gallery"],
["btnImport","导入皮肤/键盘包","Import Pack"],
["secStarter","起点模板与身份","Starter & Identity"],
["dropTip","拖入 .potepup 回炉","Drop .potepup to re-edit"],
["breedGolden","金毛","Golden"],["breedSamoyed","萨摩耶","Samoyed"],["breedHusky","哈士奇","Husky"],
["breedMalamute","阿拉斯加","Malamute"],["breedJrt","刀哥","Terrier"],["breedShepherd","德牧","Shepherd"],["breedBlank","空白模板","Blank"],
["lblSkinId","皮肤 ID","Skin ID"],["lblSkinName","显示名称","Name"],["lblSkinNameEn","英文名","English Name"],
["lblSizeClass","体型","Size"],["lblEyeStyle","眼型","Eye Style"],["lblIrisColor","虹膜","Iris"],["lblBadge","徽章","Badge"],
["optBean","bean · 豆豆眼","bean · Bean Eye"],["optAlmondAmber","almond · 杏仁琥珀眼","almond · Almond Amber"],["optAlmond","almond_whale · 斜视","almond_whale · Side-Eye"],
["secParts","4 部件透明 PNG 管理","4-Part Transparent PNGs"],["btnResetPlace","重置","Reset"],
["secPalette","毛色吸管与配色","Fur Eyedropper & Palette"],["btnAutoSample","一键吸取毛色","Auto-Sample Fur"],
["lblManualPick","画布取色：","Pick:"],["pickLeg1","前腿主色","Leg Primary"],["pickLeg2","前腿阴影","Leg Shade"],["pickLip","上唇三色","Lip 3-Tone"],
["secAnchorCanvas","416×416 交互式锚点校准画布","416×416 Interactive Anchor Canvas"],
["anchorDragHint","直接拖拽彩色手柄校准眼、鼻、嘴、耳根、尾根、肩爪与颈部变形区","Drag colored handles to align eyes, nose, mouth, pivots, paws & neckWarp"],
["btnGuides","辅助线","Guides"],["btnHpGuide","耳机对齐","Headset Guide"],
["lgEye","眼/鼻","Eye/Nose"],["lgMouth","微笑/舌","Mouth/Tongue"],["lgPivot","耳/尾/颈","Ear/Tail/Neck"],
["lgPaw","肩/落爪","Shoulder/Rest"],["lgWarp","neckWarp","neckWarp"],["lgMuzzle","2.5D 嘴筒","2.5D Snout"],
["secDiyZones","🎨 全身色块与 2.5D 嘴筒 DIY","🎨 Body Zones & 2.5D Snout DIY"],
["btnDiyEnabled","DIY 已启用","DIY Enabled"],["btnDiyDisabled","DIY 已暂停","DIY Paused"],
["diyCountBadge","{n} 分区启用","{n} Zone(s) On"],
["lblDiyPresets","一键花色配方：","Coat Presets:"],
["preGsSaddle","德牧黑口套·铁包金","GS Black Muzzle & Tan"],
["preShibaSocks","柯基/柴犬白嘴套·白手套","Shiba White Snout & Socks"],
["preIceSmoke","冰蓝鸳鸯眼·烟灰挑染","Ice Heterochromia & Smoke"],
["preResetDiy","重置分区染色","Reset DIY Zones"],
["diyTabMuzzle","2.5D 伪立体嘴筒","2.5D Snout & Mask"],
["diyTabFace","面部特征色块","Facial Markings"],
["diyTabFur","全身 9 区毛色","9-Zone Body Fur"],
["diyTabLimbs","四肢与勾线","Limbs, Socks & Ink"],
["znMuzzle","2.5D 嘴筒","2.5D Muzzle"],["znBrows","四眼豆眉","Brows"],["znCheeks","脸颊腮红","Cheeks"],["znEyes","鸳鸯异色瞳","Eyes"],
["znCrown","头顶脑门","Crown"],["znFaceBase","脸颊底色","Face Base"],["znBackSaddle","背鞍披肩","Back Saddle"],
["znChestBelly","前胸腹部","Chest/Belly"],["znHindLeg","后腿臀部","Hind Leg"],
["znEarsOuter","耳外廓","Outer Ears"],["znEarsInner","耳内绒","Inner Ears"],
["znTailBase","尾巴主色","Tail Base"],["znTailTip","尾尖挑染","Tail Tip"],
["znPawSocks","前爪袜套","Paw Socks"],["znLimbsInk","前腿与描边","Forelegs & Ink"],
["mzNone","无口套","None"],["mzSoft","德牧渐变黑口套","Soft Mask"],["mzSnout","立体圆吻块","Snout Patch"],["mzBridge","连鼻梁面罩","Bridge Mask"],
["mzColor","口套主色","Muzzle Color"],["mzBridgeCol","鼻梁高光色","Bridge Highlight"],
["mzSyncLip","自动同步微笑唇罩色","Sync Smile Lip Cover"],
["mzFeather","水彩柔化 feather","Feather"],["mzParallax","2.5D 视差 parallax","2.5D Parallax"],["mzOpacity","浓度 opacity","Opacity"],
["mzCanvasTip","提示：开启口套后可直接在上方 416×416 画布拖拽橙色手柄微调位置与大小","Tip: Drag orange handles on the 416×416 canvas above to adjust snout position & size"],
["brNone","无眉斑","None"],["brPips","四眼豆眉","Pip Dots"],["brArch","灵动弧眉","Arch Brows"],
["ckNone","无脸颊斑","None"],["ckBlush","柔和腮红","Soft Blush"],["ckPatch","水彩色斑","Cheek Patch"],
["lblSize","大小 size","Size"],["lblStrength","染色强度","Strength"],["lblDepth","背鞍深度","Saddle Depth"],["lblRatio","尾尖比例","Tip Ratio"],
["lblHetero","启用左右独立瞳色（鸳鸯眼）","Custom Left/Right Eye Colors (Heterochromia)"],
["lblEyeL","左眼瞳色","Left Eye"],["lblEyeR","右眼瞳色","Right Eye"],["lblEyeBase","基础瞳色","Base Eye"],["lblIrisAmber","虹膜琥珀色","Iris Color"],
["lblNoseCol","鼻头颜色","Nose Color"],["lblTongueCol","舌头主色","Tongue Color"],
["lblSockOn","启用前爪袜套 / 白手套 / 黑爪尖","Enable Foreleg Paw Socks / Toe Tips"],
["lblSockCol","袜套颜色","Sock Color"],["lblSockLen","袜套长度","Sock Length"],
["toastPresetApplied","已应用花色配方：{name}","Applied coat preset: {name}"],
["toastDiyReset","已无损还原原图天然毛色与默认分区","Restored original untinted fur & reset DIY zones"],
["inspFace","面部眼鼻嘴","Face & Mouth"],["inspLimbs","耳尾肩爪","Ears & Paws"],["inspWarp","变形与耳机","Warp & Headset"],["inspPhys","物理参数","Physics"],
["secKbIdentity","机械键盘主题信息与预设起点","Keyboard Theme Identity & Presets"],["kbDropTip","支持拖入 .potepup-kb 回炉","Drop .potepup-kb to re-edit"],
["kbCream","暖奶油","Cream"],["kbEspresso","胡桃黑","Espresso"],["kbSakura","樱粉奶","Sakura"],["kbMint","薄荷青","Mint"],
["kbCyber","赛博薄荷","Cyber Mint"],["kbSunset","落日琥珀","Sunset Amber"],["kbGold","暗夜黑金","Obsidian Gold"],
["lblKbId","主题 ID","Theme ID"],["lblKbName","主题名称","Display Name"],["lblKbNameEn","英文名","English Name"],
["secKbCase","外壳与定位板","Case & Switch Plate"],["secKbAlpha","字母键帽 (Alpha)","Alpha Keycaps"],
["secKbMod","修饰键帽 (Mod)","Modifier Keycaps"],["secKbAccent","强调键帽 (Esc / Enter)","Accent Keycaps"],
["secKbMouse","3D 无线鼠标","3D Wireless Mouse"],["secKbRgb","默认 RGB 背光模式","Default RGB Backlight"],
["rgbOff","关闭","Off"],["rgbBreathe","呼吸灯","Breathe"],["rgbRainbow","彩虹流光","Rainbow"],
["lblRgbColor","呼吸主色","Glow Color"],["lblRgbBright","亮度","Bright"],["lblRgbSpeed","速度","Speed"],
["secLiveStage","60FPS 真引擎实时舞台","60FPS Live Engine Stage"],
["bgChecker","棋盘格","Checker"],["bgWarm","暖米底","Warm"],["bgDark","深色","Dark"],
["actTyping","敲键打字","Typing"],["actMouse","移动握鼠","Mouse Grip"],["actHeadset","戴电竞耳机","Headset"],
["actPet","摸头眯眼","Head Pat"],["actNap","打哈欠/趴睡","Yawn / Nap"],
["secValidateExport","实时安全校验与打包导出","Live Security Check & Export"],
["btnExportZip","导出 .potepup (ZIP)","Export .potepup (ZIP)"],["btnExportJson","导出 .potepup.json","Export .potepup.json"],
["btnExportKb","导出 .potepup-kb","Export .potepup-kb"],
["exportNote","导出后可直接拖入 PotePup 桌面端窗口换肤，或使用 validate.mjs 复检。","Drop exported files into PotePup desktop app, or check via validate.mjs."],
["galTitle","预设模板画廊 · Starter Gallery","Starter Gallery · Ready-to-Use Packs"],
["galSub","7 款 100% 离线原创衍生皮肤与精品机械键盘主题，支持一键载入工坊二次微调，或直接下载成品包体验换肤。","7 offline derivative dog skins & mechanical keyboard themes. Load in Studio to tweak, or download straight into PotePup."],
["galBadge1","零外链 · 100% 本地合成","Zero External URLs · Offline"],["galBadge2","自动通过 validate.mjs 校验","100% validate.mjs Compliant"],
["galDogsHead","🐾 原创衍生狗狗皮肤包 (.potepup)","🐾 Original Derivative Dog Skins (.potepup)"],
["galKbsHead","⌨️ 精品机械键盘主题 (.potepup-kb)","⌨️ Boutique Mechanical Keyboard Themes (.potepup-kb)"],
["dropTitle","松手导入皮肤包或键盘主题","Drop Skin Pack or Keyboard Theme"],
["dropDesc","支持 .potepup (ZIP)、.potepup.json、.potepup-kb 或 manifest.json + PNG 文件","Accepts .potepup (ZIP), .potepup.json, .potepup-kb, or manifest.json + PNGs"],
["validOkShort","校验通过","Valid Pack"],["validErrShort","{n} 项错误","{n} Error(s)"],
["validOkFull","校验通过：符合 PotePup v1 安全与结构规范","Valid: passes PotePup v1 security & schema checks"],
["validErrFull","发现 {n} 项规范错误，请修正后再导出","{n} validation issue(s) found — fix before export"],
["partCore","core 主体","core Body"],["partTail","tail 尾巴","tail"],["partEarL","earLeft 左耳","earLeft"],["partEarR","earRight 右耳","earRight"],
["btnUpload","替换","Replace"],["btnClear","清空","Clear"],["emptyEar","无独立耳 (null)","None (null)"],
["btnLoadStudio","载入工坊微调","Load in Studio"],["btnDownload","一键下载","Download"],
["toastSampled","已自动吸取前腿毛色与上唇三色","Sampled leg fur & 3-tone upper lip colors from core"],
["toastImportedSkin","已导入皮肤包：{name}","Imported skin pack: {name}"],["toastImportedKb","已导入键盘主题：{name}","Imported keyboard theme: {name}"],
["toastExported","已生成下载：{file}","Exported: {file}"],["toastLoaded","已载入工坊：{name}","Loaded into studio: {name}"],
["idBuiltinWarn","ID \"{id}\" 与内置名称冲突，请改为自定义 ID。","ID \"{id}\" collides with a built-in ID."],
["idRegexWarn","ID 需为 2–32 位小写字母、数字、_ 或 -。","ID must match 2–32 chars of a-z, 0-9, _ or -."],
["pickPrompt","点击画布吸取「{label}」（Esc 取消）","Click canvas to pick {label} (Esc cancels)"],
["corePropsTitle","core · 主体比例与偏移","core · Body Proportions"],["partPlaceTitle","{part} · 位置与旋转","{part} · Placement & Rotation"],
["btnSponsor","赞赏支持","Sponsor"],
["galSponsorTitle","喜欢 PotePup 离线工坊？请作者喝杯咖啡 ☕","Enjoying PotePup Offline Workshop? Buy the author a coffee ☕"],
["galSponsorDesc","完全免费、100% 离线开源。你的每一份支持，都会化作更多原创犬种与贴心更新。","100% free, offline, and open source. Your support fuels new dog breeds and updates."],
["btnSponsorCard","查看微信赞赏码","WeChat Tip QR"],
["sponsorPill","♥ 微信赞赏","♥ WeChat Tip"],
["sponsorTitle","请作者喝杯咖啡","Buy the Author a Coffee"],
["sponsorDesc","PotePup 与离线皮肤工坊持续免费开源维护，欢迎扫码请作者喝杯咖啡。","PotePup & Workshop are maintained free and open source. Scan to support ongoing updates."],
["sponsorNote","微信扫一扫 · 感谢每一份心意 🐾","Scan with WeChat · Thank you for your support 🐾"]
];
const I18N={ zh:{},en:{} };
I18N_ROWS.forEach((r)=>{ I18N.zh[r[0]]=r[1];I18N.en[r[0]]=r[2];});
function rgbToHex(r,g,b) {
return "#"+[r,g,b].map((n)=>clampB(n).toString(16).padStart(2,"0")).join("").toUpperCase();
}
function hexToRgb(hex) {
let s=String(hex||"#CCCCCC").replace("#","").trim();
if (s.length===3) s=s[0]+s[0]+s[1]+s[1]+s[2]+s[2];
return { r:parseInt(s.slice(0,2),16)||0,g:parseInt(s.slice(2,4),16)||0,b:parseInt(s.slice(4,6),16)||0 };
}
const shiftHex=(hex,d)=>{ const c=hexToRgb(hex);return rgbToHex(c.r+d,c.g+d,c.b+d);};
const grad3=(h)=>[shiftHex(h,14),h.toUpperCase(),shiftHex(h,-18)];
const grad5=(h)=>[shiftHex(h,22),shiftHex(h,10),h.toUpperCase(),shiftHex(h,-12),shiftHex(h,-24)];
const firstCol=(v,fb)=>(Array.isArray(v)?String(v[Math.floor(v.length/2)]||v[0]):(typeof v==="string"&&v[0]==="#"?v:(fb||"#CCCCCC")));
function toHex6(v,fb) {
const s=firstCol(v,fb||"#CCCCCC");
if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
if (/^#[0-9a-fA-F]{3}$/.test(s)) return ("#"+s[1]+s[1]+s[2]+s[2]+s[3]+s[3]).toUpperCase();
return (fb||"#CCCCCC").toUpperCase();
}
const smoothstep=(e0,e1,x)=>{ const u=clamp((x-e0)/Math.max(1e-5,e1-e0),0,1);return u*u*(3-2*u);};
const FUR_KEYS=["crown","faceBase","backSaddle","chestBelly","hindLeg","earsOuter","earsInner","tailBase","tailTip"];
const MUZZLE_STYLES=["none","soft_mask","snout_patch","bridge_mask"];
const BROW_STYLES=["none","pip_dots","arch_brows"];
const CHEEK_STYLES=["none","soft_blush","cheek_patch"];
const fz=(e,c,s,x)=>Object.assign({ enabled:!!e,color:c,strength:s },x||{});
function makeDefaultDiyZones() {
return {
enabled:true,furZonesBaked:false,
muzzle:{ style:"none",color:"#2A221F",bridgeColor:"#463933",opacity:0.92,rx:28,ry:22,offsetX:0,offsetY:4,feather:0.45,parallax:1.18,syncLipCover:true },
brows:{ style:"none",color:"#E8B474",size:1.0,offsetX:0,offsetY:0,opacity:0.92 },
cheeks:{ style:"none",color:"#F29B9B",size:1.0,opacity:0.55 },
eyes:{ leftColor:null,rightColor:null },
pawSocks:{ enabled:false,color:"#FFFDF9",length:0.34 },
furZones:{
crown:fz(0,"#3B302B",0.85),faceBase:fz(0,"#E5B37A",0.85),backSaddle:fz(0,"#332925",0.90,{ depth:0.52 }),
chestBelly:fz(0,"#ECC08B",0.85),hindLeg:fz(0,"#E4B278",0.85),earsOuter:fz(0,"#352B27",0.88),
earsInner:fz(0,"#E6A98A",0.82),tailBase:fz(0,"#352B27",0.88),tailTip:fz(0,"#FFF9F0",0.88,{ ratio:0.38 })
}
};
}
function normalizeDiyZones(raw) {
const d=makeDefaultDiyZones();
if (!raw||typeof raw!=="object") return d;
d.enabled=raw.enabled!==false;
d.furZonesBaked=Boolean(raw.furZonesBaked);
if (raw.muzzle&&typeof raw.muzzle==="object") {
const m=raw.muzzle;
d.muzzle={
style:MUZZLE_STYLES.includes(m.style)?m.style:"none",
color:toHex6(m.color,d.muzzle.color),bridgeColor:toHex6(m.bridgeColor,d.muzzle.bridgeColor),
opacity:clamp(Number(m.opacity ?? d.muzzle.opacity),0.05,1),
rx:clamp(Number(m.rx ?? d.muzzle.rx),8,80),ry:clamp(Number(m.ry ?? d.muzzle.ry),6,70),
offsetX:clamp(Number(m.offsetX ?? 0),-60,60),offsetY:clamp(Number(m.offsetY ?? 4),-60,60),
feather:clamp(Number(m.feather ?? d.muzzle.feather),0.05,0.98),
parallax:clamp(Number(m.parallax ?? d.muzzle.parallax),0.6,1.8),
syncLipCover:m.syncLipCover!==false
};
}
if (raw.brows&&typeof raw.brows==="object") {
const b=raw.brows;
d.brows={
style:BROW_STYLES.includes(b.style)?b.style:"none",
color:toHex6(b.color,d.brows.color),size:clamp(Number(b.size ?? 1),0.3,2.4),
offsetX:clamp(Number(b.offsetX ?? 0),-40,40),offsetY:clamp(Number(b.offsetY ?? 0),-40,40),
opacity:clamp(Number(b.opacity ?? d.brows.opacity),0.05,1)
};
}
if (raw.cheeks&&typeof raw.cheeks==="object") {
const c=raw.cheeks;
d.cheeks={
style:CHEEK_STYLES.includes(c.style)?c.style:"none",
color:toHex6(c.color,d.cheeks.color),size:clamp(Number(c.size ?? 1),0.3,2.4),
opacity:clamp(Number(c.opacity ?? d.cheeks.opacity),0.05,1)
};
}
if (raw.eyes&&typeof raw.eyes==="object") {
d.eyes={
leftColor:raw.eyes.leftColor?toHex6(raw.eyes.leftColor,"#16110D"):null,
rightColor:raw.eyes.rightColor?toHex6(raw.eyes.rightColor,"#16110D"):null
};
}
if (raw.pawSocks&&typeof raw.pawSocks==="object") {
d.pawSocks={
enabled:Boolean(raw.pawSocks.enabled),color:toHex6(raw.pawSocks.color,d.pawSocks.color),
length:clamp(Number(raw.pawSocks.length ?? d.pawSocks.length),0.1,0.85)
};
}
if (raw.furZones&&typeof raw.furZones==="object") {
FUR_KEYS.forEach((k)=>{
const s=raw.furZones[k];
if (!s||typeof s!=="object") return;
const o={ enabled:Boolean(s.enabled),color:toHex6(s.color,d.furZones[k].color),strength:clamp(Number(s.strength ?? d.furZones[k].strength),0.05,1) };
if (k==="backSaddle") o.depth=clamp(Number(s.depth ?? 0.52),0.15,0.9);
if (k==="tailTip") o.ratio=clamp(Number(s.ratio ?? 0.38),0.1,0.85);
d.furZones[k]=o;
});
}
return d;
}
function hasActiveFurZones(dz,partKind) {
if (!dz||dz.enabled===false||!dz.furZones) return false;
const f=dz.furZones;
if (partKind==="core") return Boolean(f.crown.enabled||f.faceBase.enabled||f.backSaddle.enabled||f.chestBelly.enabled||f.hindLeg.enabled);
if (partKind==="earLeft"||partKind==="earRight") return Boolean(f.earsOuter.enabled||f.earsInner.enabled);
if (partKind==="tail") return Boolean(f.tailBase.enabled||f.tailTip.enabled);
return FUR_KEYS.some((k)=>Boolean(f[k]&&f[k].enabled));
}
function countActiveDiyZones(dz) {
if (!dz||dz.enabled===false) return 0;
let n=0;
if (dz.muzzle&&dz.muzzle.style!=="none") n++;
if (dz.brows&&dz.brows.style!=="none") n++;
if (dz.cheeks&&dz.cheeks.style!=="none") n++;
if (dz.eyes&&(dz.eyes.leftColor||dz.eyes.rightColor)) n++;
if (dz.pawSocks&&dz.pawSocks.enabled) n++;
FUR_KEYS.forEach((k)=>{ if (dz.furZones&&dz.furZones[k]&&dz.furZones[k].enabled) n++;});
return n;
}
function furZoneSig(dz,partKind,anc,pl) {
if (!hasActiveFurZones(dz,partKind)) return "raw";
const f=dz.furZones;
if (partKind==="core") {
const np=(anc&&anc.neckPivot)||{ x:282,y:144 },sh=(anc&&anc.nearShoulder)||{ x:258,y:274 },le=(anc&&anc.leftEye)||{ cx:268,cy:74 },re=(anc&&anc.rightEye)||{ cx:309,cy:60 };
return ["core",Math.round(np.y),Math.round(sh.x),Math.round(le.cy),Math.round(re.cy),...["crown","faceBase","backSaddle","chestBelly","hindLeg"].map((k)=>`${k}:${f[k].enabled ? 1 : 0}:${f[k].color}:${r2(f[k].strength)}:${r2(f[k].depth || 0)}`)].join("|");
}
if (partKind==="earLeft"||partKind==="earRight") return `${partKind}|${f.earsOuter.enabled ? 1 : 0}:${f.earsOuter.color}:${r2(f.earsOuter.strength)}|${f.earsInner.enabled ? 1 : 0}:${f.earsInner.color}:${r2(f.earsInner.strength)}`;
const tp=(anc&&anc.tailPivot)||{ x:102,y:292 },tpl=pl||{ x:22,y:175,w:110,h:157 };
return `tail|${Math.round(tp.x - tpl.x)}:${Math.round(tp.y - tpl.y)}|${f.tailBase.enabled ? 1 : 0}:${f.tailBase.color}:${r2(f.tailBase.strength)}|${f.tailTip.enabled ? 1 : 0}:${f.tailTip.color}:${r2(f.tailTip.strength)}:${r2(f.tailTip.ratio || 0.38)}`;
}
const DIY_PRESETS={
gs_saddle:{
labelKey:"preGsSaddle",pal:{ legPrimary:"#E3AE74",legShade:"#C99259",ink:"#38261B",nose:"#18120F" },
zones:{
enabled:true,
muzzle:{ style:"soft_mask",color:"#231C19",bridgeColor:"#4A3C35",opacity:0.96,rx:34,ry:25,offsetX:1,offsetY:1,feather:0.38,parallax:1.22,syncLipCover:true },
brows:{ style:"pip_dots",color:"#E8B474",size:1.05,offsetX:0,offsetY:0,opacity:0.94 },
cheeks:{ style:"none",color:"#F29B9B",size:1.0,opacity:0.50 },
eyes:{ leftColor:"#2B1A10",rightColor:"#2B1A10" },pawSocks:{ enabled:true,color:"#2B2320",length:0.24 },
furZones:{ crown:fz(1,"#362C27",0.86),faceBase:fz(1,"#E3AD72",0.86),backSaddle:fz(1,"#2B2320",0.92,{ depth:0.56 }),chestBelly:fz(1,"#E8B982",0.84),hindLeg:fz(1,"#E0AA6E",0.86),earsOuter:fz(1,"#2E2522",0.90),earsInner:fz(1,"#E6A988",0.84),tailBase:fz(1,"#2E2522",0.90),tailTip:fz(1,"#1E1816",0.88,{ ratio:0.36 }) }
}
},
shiba_socks:{
labelKey:"preShibaSocks",pal:{ legPrimary:"#E59856",legShade:"#CC7E3F" },
zones:{
enabled:true,
muzzle:{ style:"snout_patch",color:"#FFFDF9",bridgeColor:"#FFF5E8",opacity:0.95,rx:28,ry:22,offsetX:1,offsetY:5,feather:0.36,parallax:1.18,syncLipCover:true },
brows:{ style:"pip_dots",color:"#FFF9F0",size:1.0,offsetX:0,offsetY:0,opacity:0.94 },
cheeks:{ style:"soft_blush",color:"#F6A6A6",size:0.95,opacity:0.45 },
eyes:{ leftColor:null,rightColor:null },pawSocks:{ enabled:true,color:"#FFFDF9",length:0.38 },
furZones:{ crown:fz(1,"#DF8B49",0.82),faceBase:fz(1,"#E59654",0.80),backSaddle:fz(0,"#332925",0.90,{ depth:0.52 }),chestBelly:fz(1,"#FFFDF8",0.92),hindLeg:fz(1,"#E49553",0.78),earsOuter:fz(1,"#D98240",0.85),earsInner:fz(1,"#FFF6EC",0.85),tailBase:fz(1,"#DF8B49",0.84),tailTip:fz(1,"#FFFDF9",0.92,{ ratio:0.42 }) }
}
},
ice_smoke:{
labelKey:"preIceSmoke",pal:{ legPrimary:"#9BA3B0",legShade:"#7B8494" },
zones:{
enabled:true,
muzzle:{ style:"bridge_mask",color:"#F8FAFC",bridgeColor:"#E2E8F0",opacity:0.84,rx:26,ry:20,offsetX:0,offsetY:4,feather:0.50,parallax:1.16,syncLipCover:true },
brows:{ style:"arch_brows",color:"#475569",size:0.95,offsetX:0,offsetY:0,opacity:0.88 },
cheeks:{ style:"soft_blush",color:"#F4A4B8",size:1.0,opacity:0.46 },
eyes:{ leftColor:"#2EA8E6",rightColor:"#D9821E" },pawSocks:{ enabled:true,color:"#F8FAFC",length:0.36 },
furZones:{ crown:fz(1,"#525B68",0.80),faceBase:fz(0,"#E5B37A",0.85),backSaddle:fz(1,"#48515E",0.85,{ depth:0.48 }),chestBelly:fz(1,"#F8FAFC",0.86),hindLeg:fz(0,"#E4B278",0.85),earsOuter:fz(1,"#3E4652",0.88),earsInner:fz(1,"#F3C7CE",0.80),tailBase:fz(1,"#525B68",0.84),tailTip:fz(1,"#F8FAFC",0.92,{ ratio:0.44 }) }
}
}
};
function makeKbPack(cfg) {
return {
schemaVersion:1,packType:"keyboard-theme",
id:cfg.id,name:cfg.name,nameEn:cfg.nameEn,author:"PotePup Workshop",version:"1.0.0",
description:cfg.descZh,descriptionEn:cfg.descEn,
case:{ top:grad3(cfg.cTop),wallLeft:grad3(cfg.cWL),wallFront:grad3(cfg.cWF),border:cfg.border,feet:cfg.feet },
plate:{ fill:grad3(cfg.plate),border:cfg.border },
keycaps:{ alpha:cfg.alpha,mod:cfg.mod,space:cfg.space||clone(cfg.alpha),accent:cfg.accent },
rgb:{ defaultMode:cfg.rgbMode,glowColor:cfg.glow,brightness:0.85,speed:1.1 },
mouse:{ top:grad5(cfg.mTop),skirt:grad3(cfg.mSkirt),wheel:grad3(cfg.mWheel),border:cfg.border,aura:cfg.glow }
};
}
const GALLERY_KBS=[
makeKbPack({
id:"cyber_mint_kb",name:"赛博薄荷",nameEn:"Cyber Mint",
descZh:"深石墨机壳搭配清透薄荷青键帽与彩虹流光背光。",descEn:"Deep graphite chassis with icy mint keycaps and neon teal glow.",
cTop:"#222B35",cWL:"#171E26",cWF:"#12181F",border:"#0A0F14",feet:"#121A22",plate:"#14222C",
alpha:{ top:"#E6FFF8",topLit:"#7CF7DC",leftWall:"#B5E8DC",frontWall:"#8FD1C2",wallLit:"#3DD4B4",legend:"#123438",legendLit:"#082024",hi:"rgba(240,255,252,0.9)" },
mod:{ top:"#334654",topLit:"#55DFC4",leftWall:"#263642",frontWall:"#1B2833",wallLit:"#2BB59A",legend:"#B8F7E8",legendLit:"#0B2428",hi:"rgba(184,247,232,0.35)" },
space:{ top:"#C9FAF0",topLit:"#6EF2D6",leftWall:"#9BDCD0",frontWall:"#77C2B4",wallLit:"#36C9AA",legend:"#19484D",legendLit:"#092124",hi:"rgba(235,255,250,0.85)" },
accent:{ top:"#23D5AB",topLit:"#8BFFE4",leftWall:"#19B08D",frontWall:"#128D70",wallLit:"#2FE0B8",legend:"#0B2421",legendLit:"#061614",hi:"rgba(220,255,246,0.65)" },
rgbMode:"rainbow",glow:"#2AF5C5",mTop:"#24303A",mSkirt:"#141D24",mWheel:"#23D5AB"
}),
makeKbPack({
id:"sunset_amber_kb",name:"落日琥珀",nameEn:"Sunset Amber",
descZh:"暖橙晚霞配色机械键盘与无线小鼠，搭配柔和琥珀呼吸背光。",descEn:"Warm terracotta sunset case with coral accents and amber breathing RGB.",
cTop:"#F7C9A8",cWL:"#CD7D53",cWF:"#B05E38",border:"#361D14",feet:"#5A3324",plate:"#4A2A22",
alpha:{ top:"#FFF6EC",topLit:"#FFD485",leftWall:"#EBC9B0",frontWall:"#D6A787",wallLit:"#E68D47",legend:"#4A271B",legendLit:"#2E150C",hi:"rgba(255,250,244,0.9)" },
mod:{ top:"#F2B694",topLit:"#FFBF69",leftWall:"#D7926D",frontWall:"#BC7552",wallLit:"#DC7A35",legend:"#3F1F15",legendLit:"#29120A",hi:"rgba(255,240,228,0.75)" },
space:{ top:"#FBE5D3",topLit:"#FFCC70",leftWall:"#E3B89A",frontWall:"#CC9875",wallLit:"#E0883E",legend:"#73422E",legendLit:"#3D1D10",hi:"rgba(255,248,240,0.85)" },
accent:{ top:"#E85D4A",topLit:"#FF9770",leftWall:"#C74333",frontWall:"#A33124",wallLit:"#E66A3C",legend:"#FFF9F4",legendLit:"#3B130B",hi:"rgba(255,232,220,0.65)" },
rgbMode:"breathe",glow:"#FF8C42",mTop:"#FCEADB",mSkirt:"#C59071",mWheel:"#E86446"
}),
makeKbPack({
id:"obsidian_gold_kb",name:"暗夜黑金",nameEn:"Obsidian Gold",
descZh:"曜石哑光黑机身配香槟金字符与金箔强调键，沉稳高级。",descEn:"Matte obsidian chassis with brushed champagne-gold legends and warm gold RGB.",
cTop:"#1E1C1B",cWL:"#141211",cWF:"#100E0D",border:"#090807",feet:"#1B1815",plate:"#3E2F1A",
alpha:{ top:"#2B2927",topLit:"#73582B",leftWall:"#1F1D1B",frontWall:"#171514",wallLit:"#9A7432",legend:"#F4D694",legendLit:"#FFF7DF",hi:"rgba(255,235,190,0.22)" },
mod:{ top:"#3A342C",topLit:"#8B6930",leftWall:"#2B2620",frontWall:"#201C17",wallLit:"#A98037",legend:"#E9C476",legendLit:"#FFF4D6",hi:"rgba(255,232,185,0.2)" },
space:{ top:"#312D28",topLit:"#7E5E2A",leftWall:"#23201C",frontWall:"#1A1714",wallLit:"#A17934",legend:"#D8B368",legendLit:"#FFF4D6",hi:"rgba(255,235,190,0.22)" },
accent:{ top:"#D9A441",topLit:"#FFD275",leftWall:"#B4832C",frontWall:"#8F651D",wallLit:"#E5B454",legend:"#1D150A",legendLit:"#120D05",hi:"rgba(255,246,214,0.65)" },
rgbMode:"breathe",glow:"#F5C056",mTop:"#252220",mSkirt:"#171513",mWheel:"#D9A441"
})
];
const GALLERY_DOGS=[
{
id:"caramel_pup",base:"golden",name:"焦糖奶茶修勾",nameEn:"Caramel Milk-Tea Pup",
descZh:"暖烘焦糖奶茶毛色与蜜糖垂耳，温暖治愈。",descEn:"Toasted caramel milk-tea coat with honey floppy ears & matching paws.",
badge:"#D68C4E",bg:"linear-gradient(135deg,#fff6ea 0%,#f5dfc4 100%)",
pal:{ furPrimary:"#F0C594",furSecondary:"#E0A86F",furShade:"#C6864E",furHighlight:"#FCE6CA",legPrimary:"#EFC595",legShade:"#D9A06B",earInner:"#E4A478" },
recolor:(r,g,b)=>{
const lum=(0.299*r+0.587*g+0.114*b)/255;
if (lum<0.24) return [r,g,b];
const w=Math.min(1,(lum-0.24)/0.25);
return [clampB(r*(1-0.04*w)),clampB(g*(1-0.13*w)),clampB(b*(1-0.25*w))];
}
},
{
id:"mocha_cloud",base:"samoyed",name:"奶油摩卡云朵",nameEn:"Mocha Cloud Pup",
descZh:"蓬松云朵轮廓叠加燕麦摩卡奶泡色调，软糯可爱。",descEn:"Fluffy cloud silhouette tinted in warm oat-mocha cream.",
badge:"#D8B99B",bg:"linear-gradient(135deg,#fdf8f2 0%,#efe1d1 100%)",
pal:{ furPrimary:"#FBF0E2",furSecondary:"#EEDAC4",furShade:"#DCC0A3",furHighlight:"#FFF9F2",maskLight:"#FDF4E9",legPrimary:"#F9ECDC",legShade:"#E6CEB4" },
recolor:(r,g,b)=>{
const lum=(0.299*r+0.587*g+0.114*b)/255;
if (lum<0.24) return [r,g,b];
const w=Math.min(1,(lum-0.24)/0.25);
return [clampB(r*(1-0.01*w)),clampB(g*(1-0.06*w)),clampB(b*(1-0.14*w))];
}
},
{
id:"cinnamon_fox",base:"husky",name:"肉桂雪霜犬",nameEn:"Cinnamon Frost Pup",
descZh:"秋日肉桂红棕被毛搭配雪白面具与双爪，活力满满。",descEn:"Autumn cinnamon-ginger coat paired with crisp snow-white mask and paws.",
badge:"#C27550",bg:"linear-gradient(135deg,#fdf4ed 0%,#f1d8c5 100%)",
pal:{ furPrimary:"#B87252",furSecondary:"#CE8B69",furShade:"#935339",furHighlight:"#FEF9F4",maskLight:"#FEF9F4",legPrimary:"#FEF9F4",legShade:"#EBE0D6" },
recolor:(r,g,b)=>{
const lum=(0.299*r+0.587*g+0.114*b)/255;
if (lum<0.23||lum>0.86||(Math.max(r,g,b)-Math.min(r,g,b))>64) return [r,g,b];
const mid=Math.sin(clamp((lum-0.23)/0.63,0,1)*Math.PI);
return [clampB(r*(1+0.28*mid)),clampB(g*(1-0.04*mid)),clampB(b*(1-0.24*mid))];
}
},
{
id:"amber_k9_shepherd",base:"shepherd",name:"铁包金·琥珀德牧",nameEn:"Amber K9 German Shepherd",
descZh:"黑背鞍与黑口套铁包金立耳德牧，搭配温润深栗琥珀杏仁瞳。",descEn:"Authentic Black-and-Tan German Shepherd with soulful rounded-almond dark chestnut-amber eyes.",
badge:"#8C4A1B",bg:"linear-gradient(135deg,#fbf2e6 0%,#ead0b3 100%)",
pal:{ furPrimary:"#D98F4B",furSecondary:"#C47A38",furShade:"#261F1C",furHighlight:"#F0C188",legPrimary:"#D98F4B",legShade:"#A86127",earInner:"#E4B280",irisColor:"#6E3714" },
recolor:(r,g,b)=>[clampB(r*1.01),clampB(g*0.99),clampB(b*0.96)]
}
];
const CRC_TBL=new Uint32Array(256);
for (let i=0;i<256;i++) {
let c=i;
for (let k=0;k<8;k++) c=(c & 1)?(0xedb88320 ^ (c >>> 1)):(c >>> 1);
CRC_TBL[i]=c >>> 0;
}
function crc32(u8) {
let c=0xffffffff;
for (let i=0;i<u8.length;i++) c=CRC_TBL[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
return (c ^ 0xffffffff) >>> 0;
}
const u16=(a,o,v)=>{ a[o]=v & 255;a[o+1]=(v >>> 8) & 255;};
const u32=(a,o,v)=>{ a[o]=v & 255;a[o+1]=(v >>> 8) & 255;a[o+2]=(v >>> 16) & 255;a[o+3]=(v >>> 24) & 255;};
function buildZipStore(files) {
const enc=new TextEncoder(),locals=[],cds=[];
let off=0,cdLen=0;
for (const f of files) {
const nb=enc.encode(f.name),db=f.data instanceof Uint8Array?f.data:enc.encode(String(f.data)),crc=crc32(db);
const lh=new Uint8Array(30+nb.length);
u32(lh,0,0x04034b50);u16(lh,4,20);u16(lh,6,0x0800);u32(lh,14,crc);u32(lh,18,db.length);u32(lh,22,db.length);u16(lh,26,nb.length);lh.set(nb,30);
const cd=new Uint8Array(46+nb.length);
u32(cd,0,0x02014b50);u16(cd,4,20);u16(cd,6,20);u16(cd,8,0x0800);u32(cd,16,crc);u32(cd,20,db.length);u32(cd,24,db.length);u16(cd,28,nb.length);u32(cd,42,off);cd.set(nb,46);
locals.push(lh,db);cds.push(cd);off += lh.length+db.length;cdLen += cd.length;
}
const eocd=new Uint8Array(22);
u32(eocd,0,0x06054b50);u16(eocd,8,files.length);u16(eocd,10,files.length);u32(eocd,12,cdLen);u32(eocd,16,off);
const out=new Uint8Array(off+cdLen+22);
let p=0;
locals.forEach((b)=>{ out.set(b,p);p += b.length;});
cds.forEach((b)=>{ out.set(b,p);p += b.length;});
out.set(eocd,p);
return out;
}
function dataUriToBytes(uri) {
const m=/^data:image\/(png|webp);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(uri||"");
if (!m) return null;
const bin=atob(m[2].replace(/\s+/g,"")),u8=new Uint8Array(bin.length);
for (let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
return { ext:m[1].toLowerCase(),bytes:u8 };
}
function prepareExportSkinPack(skinPack) {
const out=clone(skinPack);
out.schemaVersion=1;out.packType="skin";
if (out.eyeStyle==="almond"||out.irisColor) {
const ic=toHex6(out.irisColor||(out.components&&out.components.irisColor)||(out.palette&&out.palette.irisColor),"#9E531D");
out.irisColor=ic;
if (out.components) out.components.irisColor=ic;
if (out.palette) out.palette.irisColor=ic;
}
out.diyZones=normalizeDiyZones(out.diyZones);
out.diyZones.furZonesBaked=true;
if (out.diyZones.enabled!==false&&out.diyZones.muzzle.style!=="none"&&out.diyZones.muzzle.syncLipCover!==false) {
const mc=out.diyZones.muzzle.color;
out.mouth.lipCoverColors=[shiftHex(mc,6),mc,shiftHex(mc,-6)];
}
return out;
}
function buildPotepupZipBytes(skinPack) {
const manifest=prepareExportSkinPack(skinPack);
const entries=[],partPaths={};
["core","tail","earLeft","earRight"].forEach((k)=>{
const dec=manifest.parts&&manifest.parts[k]?dataUriToBytes(manifest.parts[k]):null;
if (!dec) { partPaths[k]=null;return;}
const rel="parts/"+k+"."+dec.ext;
partPaths[k]=rel;
entries.push({ name:rel,data:dec.bytes });
});
manifest.parts=partPaths;
entries.unshift({ name:"manifest.json",data:JSON.stringify(manifest,null,2) });
return buildZipStore(entries);
}
function buildAlignedHeadphoneRig(anchors,specIn) {
const s=Object.assign({ uCenter:-4.5,vCup:-15,halfSpan:73,archV:52.5,cupRx:14.4,cupRy:20.6 },specIn||{});
const le=anchors.leftEye,re=anchors.rightEye,emx=(le.cx+re.cx)*0.5,emy=(le.cy+re.cy)*0.5;
const th=Math.atan2(re.cy-le.cy,re.cx-le.cx),thDeg=th*180/Math.PI;
const ux=Math.cos(th),uy=Math.sin(th),vx=uy,vy=-ux;
const toXY=(u,v)=>({ x:r2(emx+u*ux+v*vx),y:r2(emy+u*uy+v*vy) });
const uc=s.uCenter,vc=s.vCup,hs=s.halfSpan;
const nc=toXY(uc-hs,vc),fc=toXY(uc+hs,vc);
const thCups=Math.atan2(fc.y-nc.y,fc.x-nc.x)*180/Math.PI;
const endU=hs*0.94,ctrlU=hs*0.78,endV=vc+36,ctrlV=(s.archV-0.25*endV)/0.75;
const bs=toXY(uc-endU,endV),c1=toXY(uc-ctrlU,ctrlV),c2=toXY(uc+ctrlU,ctrlV),be=toXY(uc+endU,endV),ap=toXY(uc,s.archV);
const nl=toXY(uc-hs-34,vc+18),nr=toXY(uc+hs+30,vc+16);
return {
style:"esports_classic",farCupLayer:"back",bandWidthCrown:11.4,bandWidthEnd:7.8,bandCushionDepth:4.0,
nearCup:{ x:nc.x,y:nc.y,rx:s.cupRx,ry:s.cupRy,rot:r2(thDeg) },
farCup:{ x:fc.x,y:fc.y,rx:s.cupRx*0.94,ry:s.cupRy*0.94,rot:r2(thDeg) },
band:{ sx:bs.x,sy:bs.y,c1x:c1.x,c1y:c1.y,c2x:c2.x,c2y:c2.y,ex:be.x,ey:be.y,apexX:ap.x,apexY:ap.y },
mic:{ pivotX:6,pivotY:11,c1x:13,c1y:20.5,c2x:22,c2y:23,tipX:28.5,tipY:20.5 },
noteOrigins:{ left:{ x:nl.x,y:Math.max(26,nl.y),dx:-20,dy:-26 },right:{ x:nr.x,y:Math.max(24,nr.y),dx:20,dy:-24 } },
alignment:{ thetaEyesDeg:r2(thDeg),thetaCupsDeg:r2(thCups),deltaDeg:Math.round(Math.abs(thCups-thDeg)*1000)/1000,uCenter:uc,vCup:vc,halfSpan:hs,archV:s.archV }
};
}
function makeBlankPart(kind) {
const c=document.createElement("canvas");
c.width=kind==="core"?512:160;c.height=kind==="core"?512:200;
const ctx=c.getContext("2d");
ctx.strokeStyle="#4A3424";ctx.lineWidth=kind==="core"?7:5;
if (kind==="core") {
ctx.fillStyle="#FBE5C9";ctx.beginPath();ctx.ellipse(256,326,132,118,-0.06,0,Math.PI*2);ctx.fill();ctx.stroke();
ctx.fillStyle="#FEEAD0";ctx.beginPath();ctx.ellipse(342,146,98,92,-0.15,0,Math.PI*2);ctx.fill();ctx.stroke();
} else if (kind==="tail") {
ctx.fillStyle="#F5D2A8";ctx.beginPath();ctx.ellipse(80,104,34,72,-0.35,0,Math.PI*2);ctx.fill();ctx.stroke();
} else {
ctx.fillStyle="#EFC28F";ctx.beginPath();ctx.ellipse(80,100,38,72,kind==="earLeft"?0.12:-0.12,0,Math.PI*2);ctx.fill();ctx.stroke();
}
return c.toDataURL("image/png");
}
function cloneFromBuiltin(bid) {
if (bid==="__blank") {
const p=cloneFromBuiltin("golden");
p.id="my_pup_blank";p.name="空白修勾模板";p.nameEn="Blank Pup Starter";
p.parts={ core:makeBlankPart("core"),tail:makeBlankPart("tail"),earLeft:makeBlankPart("earLeft"),earRight:makeBlankPart("earRight") };
return p;
}
const ns=global.PotePup,b=ns.BREEDS[bid]||ns.BREEDS.golden,a=ns.BREED_ASSETS[bid]||ns.BREED_ASSETS.golden;
const meta=CLONE_META[bid]||["my_"+bid,"我的"+b.name,"My "+(b.nameEn||b.name)];
const anc=clone(b.anchors);
if (!anc.noseGeom) anc.noseGeom=clone(DEFAULT_NOSE[bid]||DEFAULT_NOSE.golden);
if (anc.muzzleAnchor&&anc.muzzleAnchor.cy===undefined) anc.muzzleAnchor.cy=anc.muzzleAnchor.y;
const hp=(b.headphoneRig&&b.headphoneRig.alignment)||{ uCenter:-4.5,vCup:-15,halfSpan:73,archV:52.5 };
const cp=(pl)=>(pl?{ x:r2(pl.x),y:r2(pl.y),w:r2(pl.w),h:r2(pl.h),cx:r2(pl.cx),cy:r2(pl.cy),rotDeg:r2(pl.rotDeg||0) }:null);
const eyeStyle=(b.components&&b.components.eyeStyle)||b.eyeStyle||"bean";
const irisColor=b.irisColor||(b.components&&b.components.irisColor)||(b.palette&&b.palette.irisColor)||(eyeStyle==="almond"?"#9E531D":undefined);
const compClone=clone(b.components);
if (irisColor) compClone.irisColor=irisColor;
const palClone=clone(b.palette);
if (irisColor) palClone.irisColor=irisColor;
return {
schemaVersion:1,packType:"skin",id:meta[0],name:meta[1],nameEn:meta[2],author:"PotePup Workshop",version:"1.0.0",
badgeColor:b.badgeColor||"#E8B074",sizeClass:b.sizeClass||"M",eyeStyle,
...(irisColor?{ irisColor }:{}),
components:compClone,
proportions:Object.assign({ bodyOffset:{ x:0,y:0 },mouseOffset:{ x:0,y:0 },legStrokeScale:1.0 },clone(b.proportions)),
anchors:anc,palette:palClone,physics:clone(b.physics),
placements:{ tail:cp(a.placements.tail),earLeft:a.images.earLeft?cp(a.placements.earLeft):null,earRight:a.images.earRight?cp(a.placements.earRight):null },
neckWarp:clone(a.neckWarp),nearMaskY:a.nearMaskY.slice(),mouth:clone(a.mouth),
parts:{ core:a.images.core,tail:a.images.tail,earLeft:a.images.earLeft||null,earRight:a.images.earRight||null },
headphoneSpec:{ uCenter:hp.uCenter,vCup:hp.vCup,halfSpan:hp.halfSpan,archV:hp.archV },
diyZones:makeDefaultDiyZones()
};
}
function convertKbPreset(kbId) {
const found=GALLERY_KBS.find((g)=>g.id===kbId);
if (found) return clone(found);
const src=(global.PotePup.KB_THEMES&&global.PotePup.KB_THEMES[kbId])||global.PotePup.KB_THEMES.cream;
return {
schemaVersion:1,packType:"keyboard-theme",
id:"my_"+src.id+"_kb",name:"自定义 · "+src.name,nameEn:"Custom "+src.id,author:"PotePup Workshop",version:"1.0.0",
case:{ top:src.caseTop.slice(),wallLeft:src.caseWallLeft.slice(),wallFront:src.caseWallFront.slice(),border:src.ink,feet:src.feet },
plate:{ fill:src.plate.slice(),border:src.ink },keycaps:clone(src.keycaps),
rgb:{ defaultMode:"breathe",glowColor:src.rgbBreathHex||"#FFB84D",brightness:0.85,speed:1.1 },
mouse:{ top:src.mouseTop.slice(),skirt:src.mouseSkirt.slice(),wheel:src.mouseWheel.slice(),border:src.ink,aura:src.mouseClickTint||"#F9B94E" }
};
}
function kbToRuntime(kb) {
const mt=Array.isArray(kb.mouse.top)?kb.mouse.top:grad5(toHex6(kb.mouse.top));
const kc=clone(kb.keycaps);
if (!kc.space) kc.space=clone(kc.alpha);
return {
id:LIVE_KB,name:kb.name,
caseTop:Array.isArray(kb.case.top)?kb.case.top:grad3(toHex6(kb.case.top)),
caseWallLeft:Array.isArray(kb.case.wallLeft)?kb.case.wallLeft:grad3(toHex6(kb.case.wallLeft)),
caseWallFront:Array.isArray(kb.case.wallFront)?kb.case.wallFront:grad3(toHex6(kb.case.wallFront)),
plate:Array.isArray(kb.plate.fill)?kb.plate.fill:grad3(toHex6(kb.plate.fill)),
ink:toHex6(kb.case.border,"#261C14"),feet:toHex6(kb.case.feet||kb.case.border,"#4E3828"),
rgbBreathHex:toHex6(kb.rgb.glowColor,"#FFB84D"),
mouseTop:mt.length===3?[mt[0],mt[0],mt[1],mt[1],mt[2]]:mt,
mouseSkirt:Array.isArray(kb.mouse.skirt)?kb.mouse.skirt:grad3(toHex6(kb.mouse.skirt)),
mouseWheel:Array.isArray(kb.mouse.wheel)?kb.mouse.wheel:grad3(toHex6(kb.mouse.wheel)),
mouseClickTint:toHex6(kb.keycaps.accent.topLit||kb.rgb.glowColor,"#F9B94E"),
keycaps:kc
};
}
const loadImg=(src)=>new Promise((res,rej)=>{ const im=new Image();im.onload=()=>res(im);im.onerror=rej;im.src=src;});
function recolorUri(uri,fn) {
if (!uri) return Promise.resolve(null);
return loadImg(uri).then((img)=>{
const c=document.createElement("canvas");
c.width=img.naturalWidth||img.width;c.height=img.naturalHeight||img.height;
const ctx=c.getContext("2d");ctx.drawImage(img,0,0);
const id=ctx.getImageData(0,0,c.width,c.height),d=id.data;
for (let i=0;i<d.length;i += 4) {
if (d[i+3]<8) continue;
const o=fn(d[i],d[i+1],d[i+2]);
d[i]=o[0];d[i+1]=o[1];d[i+2]=o[2];
}
ctx.putImageData(id,0,0);
return c.toDataURL("image/png");
});
}
function sampleCanvas(ctx,w,h,x416,y416,rad) {
const sx=Math.round((x416/DOG_SIZE)*w), sy=Math.round((y416/DOG_SIZE)*h),r=rad||3;
const x0=clamp(sx-r,0,w-1),y0=clamp(sy-r,0,h-1);
const data=ctx.getImageData(x0,y0,Math.min(w-x0,r*2+1),Math.min(h-y0,r*2+1)).data;
let sr=0,sg=0,sb=0,n=0;
for (let i=0;i<data.length;i += 4) if (data[i+3]>180) { sr += data[i];sg += data[i+1];sb += data[i+2];n++;}
return n?rgbToHex(sr/n, sg/n,sb/n):null;
}
const TINT_CACHE=new Map();
const S={
lang:"zh",view:"dog",inspTab:"face",diyTab:"muzzle",selZone:"muzzle",selPart:"core",showGuides:true,showHpGuide:false,
pickTarget:null,activePreset:null,skin:null,kb:null,
rawParts:{},rawPartImgs:{},tintedParts:{},basePalette:null,baseLipCover:null,importedBakedSig:null,
partImgs:{},partDims:{},diyEls:null,retintRaf:0,
engine:null,peripherals:null,ctrl:null,galDogs:{},drag:null,uploadPart:null,toastTm:null
};
function getMuzzleGeom(anc,mouth,mz) {
const ng=(anc&&anc.noseGeom)||{ cx:anc.muzzleAnchor.x,cy:anc.muzzleAnchor.y,rx:11,ry:9 };
const le=anc.leftEye,re=anc.rightEye,thDeg=Math.atan2(re.cy-le.cy,re.cx-le.cx)*180/Math.PI;
const baseX=ng.cx*0.52+mouth.mx*0.48,baseY=ng.cy*0.48+mouth.my*0.52-2.5;
return { baseX,baseY,cx:r2(baseX+(mz.offsetX||0)),cy:r2(baseY+(mz.offsetY||0)),rx:mz.rx||28,ry:mz.ry||22,rotDeg:r2(thDeg*0.52),eyeMidX:(le.cx+re.cx)*0.5,eyeMidY:(le.cy+re.cy)*0.5,thDeg };
}
function tintPartFallbackSync(img,partKind,dz,anc,pl) {
if (!img||!hasActiveFurZones(dz,partKind)) return null;
const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
if (!w||!h) return null;
const c=document.createElement("canvas");c.width=w;c.height=h;
const ctx=c.getContext("2d");ctx.drawImage(img,0,0);
const id=ctx.getImageData(0,0,w,h),d=id.data,f=dz.furZones;
const cols={};
FUR_KEYS.forEach((k)=>{ cols[k]=hexToRgb(f[k].color);});
const le=(anc&&anc.leftEye)||{ cx:268.5,cy:74.4 },re=(anc&&anc.rightEye)||{ cx:309.3,cy:59.9 };
const emx=(le.cx+re.cx)*0.5,emy=(le.cy+re.cy)*0.5,eSlope=(re.cy-le.cy)/Math.max(16,re.cx-le.cx);
const np=(anc&&anc.neckPivot)||{ x:282,y:144 },sh=(anc&&anc.nearShoulder)||{ x:258,y:274 },bb=(anc&&anc.bodyBase)||{ x:206,y:356 };
const tp=(anc&&anc.tailPivot)||{ x:102,y:292 },tpl=pl||{ x:22,y:175,w:110,h:157 };
const rootNx=clamp((tp.x-tpl.x)/Math.max(16, tpl.w), 0.12, 0.92), rootNy=clamp((tp.y-tpl.y)/Math.max(16,tpl.h),0.15,0.95);
const maxTailSpan=Math.max(0.45,Math.hypot(rootNx,rootNy),Math.hypot(1-rootNx,1-rootNy));
const applyZ=(rgb,col,wt)=>{
if (wt <= 0.002) return;
const lum=(0.299*rgb[0]+0.587*rgb[1]+0.114*rgb[2])/255;
const shade=clamp(0.26+0.96*lum,0.30,1.24);
rgb[0] += (col.r*shade-rgb[0])*wt;
rgb[1] += (col.g*shade-rgb[1])*wt;
rgb[2] += (col.b*shade-rgb[2])*wt;
};
const px=[0,0,0];
for (let y=0;y<h;y++) {
const ny=y/h,y4=ny*DOG_SIZE;
for (let x=0;x<w;x++) {
const i=(y*w+x)*4;
if (d[i+3]<8) continue;
const r=d[i],g=d[i+1],b=d[i+2];
const lum=(0.299*r+0.587*g+0.114*b)/255;
const inkKeep=smoothstep(0.18,0.35,lum);
if (inkKeep <= 0.003) continue;
const nx=x/w,x4=nx*DOG_SIZE;
px[0]=r;px[1]=g;px[2]=b;
if (partKind==="core") {
if (f.faceBase.enabled) {
const hd=Math.hypot((x4-(emx-6))/88, (y4-(emy+20))/78);
const mw=(1-smoothstep(0.68,1.12,hd))*(1-smoothstep(np.y+8,np.y+42,y4));
applyZ(px,cols.faceBase,mw*f.faceBase.strength*inkKeep);
}
if (f.crown.enabled) {
const eyeY=emy+eSlope*(x4-emx);
const cw=(1-smoothstep(eyeY-22,eyeY-4,y4))*(1-smoothstep(0.65,1.15,Math.hypot((x4-(emx-12))/78, (y4-(emy-34))/54)));
applyZ(px,cols.crown,cw*f.crown.strength*inkKeep);
}
if (f.chestBelly.enabled) {
const cd=Math.hypot((x4-(sh.x+20))/78, (y4-(sh.y+6))/96);
const cbw=(1-smoothstep(0.62,1.14,cd))*smoothstep(np.y+2,np.y+34,y4)*smoothstep(sh.x-52,sh.x-12,x4);
applyZ(px,cols.chestBelly,cbw*f.chestBelly.strength*inkKeep);
}
if (f.hindLeg.enabled) {
const hd=Math.hypot((x4-(bb.x-42))/74, (y4-(bb.y-18))/72);
const hlw=(1-smoothstep(0.58,1.12,hd))*smoothstep(sh.y-26,sh.y+10,y4)*(1-smoothstep(sh.x-24,sh.x+12,x4));
applyZ(px,cols.hindLeg,hlw*f.hindLeg.strength*inkKeep);
}
if (f.backSaddle.enabled) {
const dep=f.backSaddle.depth ?? 0.52;
const yEnd=np.y+44+dep*175;
const xEdge=sh.x-4+(dep-0.5)*48-Math.max(0,y4-np.y)*0.14;
const sw=smoothstep(np.y-8,np.y+24,y4)*(1-smoothstep(yEnd-28,yEnd+18,y4))*(1-smoothstep(xEdge-22,xEdge+22,x4));
applyZ(px,cols.backSaddle,sw*f.backSaddle.strength*inkKeep);
}
} else if (partKind==="earLeft"||partKind==="earRight") {
const icx=partKind==="earLeft"?0.54:0.49,icy=0.57;
const di=Math.hypot((nx-icx)/0.27, (ny-icy)/0.31);
const inMask=1-smoothstep(0.42,0.98,di);
if (f.earsOuter.enabled) applyZ(px,cols.earsOuter,(1-inMask*(f.earsInner.enabled?0.72:0.15))*f.earsOuter.strength*inkKeep);
if (f.earsInner.enabled) applyZ(px,cols.earsInner,inMask*f.earsInner.strength*inkKeep);
} else if (partKind==="tail") {
if (f.tailBase.enabled) applyZ(px,cols.tailBase,f.tailBase.strength*inkKeep);
if (f.tailTip.enabled) {
const dist=clamp(Math.hypot(nx-rootNx,ny-rootNy)/maxTailSpan,0,1);
const thr=1-(f.tailTip.ratio ?? 0.38);
const tw=smoothstep(thr-0.14,thr+0.10,dist);
applyZ(px,cols.tailTip,tw*f.tailTip.strength*inkKeep);
}
}
d[i]=clampB(px[0]);d[i+1]=clampB(px[1]);d[i+2]=clampB(px[2]);
}
}
ctx.putImageData(id,0,0);
return c.toDataURL("image/png");
}
function computeTintedPartAsync(partKind) {
const rawUri=S.rawParts[partKind];
if (!rawUri) return Promise.resolve(null);
const dz=S.skin.diyZones;
if (!hasActiveFurZones(dz,partKind)) return Promise.resolve(rawUri);
const fullSig=["core","tail","earLeft","earRight"].map((k)=>furZoneSig(dz,k,S.skin.anchors,S.skin.placements[k])).join(";");
if (S.importedBakedSig&&S.importedBakedSig===fullSig) return Promise.resolve(rawUri);
const sig=rawUri.length+":"+rawUri.slice(-36)+"||"+furZoneSig(dz,partKind,S.skin.anchors,S.skin.placements[partKind]);
if (TINT_CACHE.has(sig)) return Promise.resolve(TINT_CACHE.get(sig));
const saveCache=(u)=>{
if (!u) return rawUri;
if (TINT_CACHE.size>48) TINT_CACHE.delete(TINT_CACHE.keys().next().value);
TINT_CACHE.set(sig,u);
return u;
};
const zt=global.PotePupZoneTinter;
const ensureRawImg=S.rawPartImgs[partKind]?Promise.resolve(S.rawPartImgs[partKind]):loadImg(rawUri).then((im)=>(S.rawPartImgs[partKind]=im));
return ensureRawImg.then((im)=>{
if (zt&&typeof zt.tintPartImage==="function") {
try {
const out=zt.tintPartImage(im,partKind,dz,S.skin.anchors);
if (out&&typeof out.then==="function") return out.then((r)=>saveCache(r&&r.toDataURL?r.toDataURL("image/png"):(typeof r==="string"?r:tintPartFallbackSync(im,partKind,dz,S.skin.anchors,S.skin.placements[partKind]))));
if (out&&typeof out.toDataURL==="function") return saveCache(out.toDataURL("image/png"));
if (typeof out==="string"&&out.indexOf("data:image/")===0) return saveCache(out);
} catch (e) {}
}
return saveCache(tintPartFallbackSync(im,partKind,dz,S.skin.anchors,S.skin.placements[partKind]));
});
}
function rebuildTintedParts(onDone) {
if (!S.skin) return Promise.resolve();
const dz=S.skin.diyZones;
let coreChanged=false;
return Promise.all(["core","tail","earLeft","earRight"].map((k)=>computeTintedPartAsync(k).then((uri)=>{
if (k==="core"&&S.skin.parts.core!==uri) coreChanged=true;
S.tintedParts[k]=uri;
S.skin.parts[k]=uri;
}))).then(()=>{
dz.furZonesBaked=Boolean(hasActiveFurZones(dz)||S.importedBakedSig);
reloadPartImgs(()=>{
syncSkinLive(coreChanged);
runValidation();
if (onDone) onDone();
});
});
}
function scheduleRetint(onDone) {
if (S.retintRaf) cancelAnimationFrame(S.retintRaf);
S.retintRaf=requestAnimationFrame(()=>{ S.retintRaf=0;rebuildTintedParts(onDone);});
}
function t(k,vars) {
let str=(I18N[S.lang]&&I18N[S.lang][k])||I18N.zh[k]||k;
if (vars) Object.keys(vars).forEach((vk)=>{ str=str.replace(new RegExp("\\{"+vk+"\\}","g"),String(vars[vk]));});
return str;
}
function toast(msg) {
const n=$("ws-toast");if (!n) return;
n.textContent=msg;n.hidden=false;
clearTimeout(S.toastTm);S.toastTm=setTimeout(()=>{ n.hidden=true;},2500);
}
function downloadBlob(blob,name) {
const url=URL.createObjectURL(blob),a=document.createElement("a");
a.href=url;a.download=name;document.body.appendChild(a);a.click();document.body.removeChild(a);
setTimeout(()=>URL.revokeObjectURL(url),1500);
toast(t("toastExported",{ file:name }));
}
function hookEngineRenderDiy() {
const eng=S.engine;
if (!eng||eng.__wsDiyHooked) return;
eng.__wsDiyHooked=true;
const origRender=eng.render.bind(eng);
eng.render=function (state) {
origRender(state);
updateLiveDiyFrame(state);
};
}
function injectLiveDiyOverlay() {
if (!S.engine||!S.skin) return;
S.diyEls=null;
const fSvg=$("pet-dog-svg"),bSvg=$("pet-dog-back");
if (!fSvg) return;
// Skip fallback overlay if post-merge renderer already built native DIY SVG nodes
if (fSvg.querySelector("#dog-diy-face, [data-diy-native], #dog-diy-muzzle, #dog-muzzle-mask, #near-leg-paw-sock, #near-leg-dyn-sock")) return;
const dz=S.skin.diyZones;
if (!dz||dz.enabled===false) return;
const p=S.skin,a=p.anchors,m=p.mouth,defs=fSvg.querySelector("defs"),head=fSvg.querySelector("#dog-head");
if (!defs||!head) return;
const addStops=(g,arr)=>arr.forEach(([o,c,a])=>svgEl("stop",{ offset:o,"stop-color":c,"stop-opacity":a },g));
const els={ mz:null,br:null,ck:null,nSock:null,fSock:null,nGrad:null,fGrad:null,parallax:1.18 };
if (p.eyeStyle!=="almond") {
["left","right"].forEach((side)=>{
const col=(dz.eyes&&dz.eyes[side+"Color"])||p.palette.eyeFill;
const node=fSvg.querySelector(`#dog-eye-${side}-pupil ellipse`)||fSvg.querySelector(`#dog-eye-${side}-body > ellipse`);
if (node) node.setAttribute("fill",col);
});
}
const eyesNode=fSvg.querySelector("#dog-eyes"),muzNode=fSvg.querySelector("#dog-muzzle");
if (dz.cheeks&&dz.cheeks.style!=="none") {
const ck=dz.cheeks,ip=ck.style==="cheek_patch",sz=ck.size||1,le=a.leftEye,re=a.rightEye;
addStops(svgEl("radialGradient",{ id:"ws-diy-ck-g",cx:"50%",cy:"50%",r:"50%" },defs),[["0%",ck.color,ip?0.92:0.85],[ip?"62%":"50%",ck.color,ip?0.72:0.42],["100%",ck.color,0]]);
const g=svgEl("g",{ id:"ws-diy-cheeks",opacity:r2(ck.opacity) });
[[le.cx-11,le.cy+15,13.5*sz,8.6*sz],[re.cx+9,re.cy+13,10.5*sz,7.2*sz]].forEach(([x,y,rx,ry])=>svgEl("ellipse",{ cx:r1(x),cy:r1(y),rx:r1(rx),ry:r1(ry),transform:`rotate(-12 ${r1(x)} ${r1(y)})`,fill:"url(#ws-diy-ck-g)" },g));
head.insertBefore(g,eyesNode);els.ck=g;
}
if (dz.muzzle&&dz.muzzle.style!=="none") {
const mz=dz.muzzle,mg=getMuzzleGeom(a,m,mz),fth=clamp(mz.feather,0.05,0.95),is=Math.round(clamp((1-fth)*86,28,84));
addStops(svgEl("radialGradient",{ id:"ws-diy-mz-g",cx:"48%",cy:"50%",r:"52%" },defs),[["0%",mz.color,1],[is+"%",mz.color,mz.style==="snout_patch"?0.97:0.93],[Math.min(97,is+Math.round(fth*28))+"%",mz.color,0.54],["100%",mz.color,0]]);
addStops(svgEl("radialGradient",{ id:"ws-diy-mz-bg",cx:"45%",cy:"38%",r:"55%" },defs),[["0%",mz.bridgeColor,mz.style==="bridge_mask"?0.88:0.62],["65%",mz.bridgeColor,0.25],["100%",mz.bridgeColor,0]]);
const g=svgEl("g",{ id:"ws-diy-muzzle",opacity:r2(mz.opacity) }),inner=svgEl("g",{ transform:`translate(${mg.cx},${mg.cy}) rotate(${mg.rotDeg})` },g);
if (mz.style==="bridge_mask") {
const dx=mg.eyeMidX-mg.cx,dy=mg.eyeMidY-mg.cy;
svgEl("path",{ d:`M${r1(-mg.rx * 0.55)},${r1(-mg.ry * 0.15)} Q${r1(dx * 0.55 - 12)},${r1(dy * 0.55)} ${r1(dx - 8)},${r1(dy - 6)} Q${r1(dx)},${r1(dy - 14)} ${r1(dx + 9)},${r1(dy - 5)} Q${r1(dx * 0.55 + 12)},${r1(dy * 0.55)} ${r1(mg.rx * 0.52)},${r1(-mg.ry * 0.18)} Z`,fill:"url(#ws-diy-mz-bg)" },inner);
}
svgEl("ellipse",{ cx:0,cy:0,rx:r1(mg.rx*1.06),ry:r1(mg.ry*1.06),fill:"url(#ws-diy-mz-g)" },inner);
svgEl("ellipse",{ cx:r1(-mg.rx*0.1),cy:r1(-mg.ry*0.3),rx:r1(mg.rx*0.56),ry:r1(mg.ry*0.42),transform:"rotate(-10)",fill:"url(#ws-diy-mz-bg)" },inner);
head.insertBefore(g,eyesNode);els.mz=g;els.parallax=mz.parallax||1.18;
}
if (dz.brows&&dz.brows.style!=="none") {
const br=dz.brows,sz=br.size||1,ox=br.offsetX||0,oy=br.offsetY||0,le=a.leftEye,re=a.rightEye;
const th=Math.atan2(re.cy-le.cy,re.cx-le.cx),nx=Math.sin(th),ny=-Math.cos(th),ux=Math.cos(th),uy=Math.sin(th);
const lbx=le.cx+ux*3.2+nx*(le.ry+7.5)+ox,lby=le.cy+uy*3.2+ny*(le.ry+7.5)+oy;
const rbx=re.cx-ux*2.6+nx*(re.ry+7.0)+ox,rby=re.cy-uy*2.6+ny*(re.ry+7.0)+oy;
const g=svgEl("g",{ id:"ws-diy-brows",opacity:r2(br.opacity) });
if (br.style==="pip_dots") {
addStops(svgEl("radialGradient",{ id:"ws-diy-br-g",cx:"48%",cy:"48%",r:"52%" },defs),[["0%",br.color,1],["68%",br.color,0.9],["100%",br.color,0]]);
[[lbx,lby,5.8*sz,4.1*sz,-14],[rbx,rby,5.0*sz,3.6*sz,12]].forEach(([x,y,rx,ry,da])=>svgEl("ellipse",{ cx:r1(x),cy:r1(y),rx:r1(rx),ry:r1(ry),transform:`rotate(${r1(th * 180 / Math.PI + da)} ${r1(x)} ${r1(y)})`,fill:"url(#ws-diy-br-g)" },g));
} else {
[[lbx,lby,7.5*sz,3.8*sz,2.2,1.2],[rbx,rby,6.4*sz,3.4*sz,1.2,2.0]].forEach(([x,y,w,sw,y0,y1])=>svgEl("path",{ d:`M${r1(x - ux * w)},${r1(y - uy * w + y0)} Q${r1(x + nx * 3)},${r1(y + ny * 3 - 1.5)} ${r1(x + ux * w)},${r1(y + uy * w + y1)}`,fill:"none",stroke:br.color,"stroke-width":r1(sw),"stroke-linecap":"round" },g));
}
head.insertBefore(g,muzNode);els.br=g;
}
if (dz.pawSocks&&dz.pawSocks.enabled) {
const ps=dz.pawSocks,s0=Math.round(clamp((1-ps.length)*100-9,12,86)),s1=Math.min(96,s0+14);
const mkSg=(sr,id)=>{
let dn=sr.querySelector("defs")||sr.insertBefore(svgEl("defs"),sr.firstChild);
const lg=svgEl("linearGradient",{ id,gradientUnits:"userSpaceOnUse",x1:260,y1:270,x2:318,y2:375 },dn);
addStops(lg,[["0%",ps.color,0],[s0+"%",ps.color,0],[s1+"%",ps.color,0.92],["100%",ps.color,0.96]]);
return lg;
};
const ns=fSvg.querySelector("#near-leg-dyn-shade");
if (ns&&ns.parentNode) { els.nGrad=mkSg(fSvg,"ws-diy-nsock-g");els.nSock=svgEl("path",{ id:"ws-diy-near-sock",fill:"url(#ws-diy-nsock-g)" },ns.parentNode);}
const fs=bSvg&&bSvg.querySelector("#far-leg-dyn-stroke");
if (fs&&fs.parentNode) { els.fGrad=mkSg(bSvg,"ws-diy-fsock-g");els.fSock=svgEl("path",{ id:"ws-diy-far-sock",fill:"url(#ws-diy-fsock-g)" });fs.parentNode.insertBefore(els.fSock,fs);}
}
S.diyEls=els;
if (S.engine.lastState) updateLiveDiyFrame(S.engine.lastState);
}
function updateLiveDiyFrame(st) {
const els=S.diyEls,eng=S.engine;
if (!els||!eng||!eng.el||!st) return;
if (st.zeroDeform) return;
const yawN=clamp((st.yawDeg||0)/20, -1.15, 1.15), pitchN=clamp((st.pitchDeg || 0)/16,-1.15,1.25);
const bow=Math.min(Math.max(0,pitchN),1.12),pUp=Math.min(0,pitchN),tBow=clamp(st.typingBow||0,0,1.25);
if (els.mz) {
const par=els.parallax||1.18;
const mtx=(yawN>0?yawN*4.2:yawN*8.6)*par,mty=(bow*6.8+tBow*1.0+pUp*6.0)*par;
els.mz.setAttribute("transform",`translate(${mtx.toFixed(2)},${mty.toFixed(2)})`);
}
if (els.br) {
const btx=(yawN>0?yawN*3.1:yawN*6.2)*1.05,bty=(bow*6.6+tBow*1.1+pUp*4.4)*1.04;
els.br.setAttribute("transform",`translate(${btx.toFixed(2)},${bty.toFixed(2)})`);
}
if (els.ck) {
const ctx=(yawN>0?yawN*3.3:yawN*6.8),cty=(bow*6.5+tBow*1.0+pUp*4.8);
els.ck.setAttribute("transform",`translate(${ctx.toFixed(2)},${cty.toFixed(2)})`);
}
const anc=eng.preset&&eng.preset.anchors;
if (els.nSock&&eng.el.nearLegFill&&anc) {
els.nSock.setAttribute("d",eng.el.nearLegFill.getAttribute("d")||"");
const np=eng.stageToLocal(st.nearPawX ?? anc.nearRestStage.x,st.nearPawY ?? anc.nearRestStage.y);
els.nGrad.setAttribute("x1",r1(anc.nearShoulder.x));els.nGrad.setAttribute("y1",r1(anc.nearShoulder.y));
els.nGrad.setAttribute("x2",r1(np.x));els.nGrad.setAttribute("y2",r1(np.y));
}
if (els.fSock&&eng.el.farLegFill&&anc) {
els.fSock.setAttribute("d",eng.el.farLegFill.getAttribute("d")||"");
const fp=eng.stageToLocal(st.farPawX ?? anc.farRestStage.x,st.farPawY ?? anc.farRestStage.y);
els.fGrad.setAttribute("x1",r1(anc.farShoulder.x));els.fGrad.setAttribute("y1",r1(anc.farShoulder.y));
els.fGrad.setAttribute("x2",r1(fp.x));els.fGrad.setAttribute("y2",r1(fp.y));
}
}
function syncSkinLive(reloadTex) {
if (!S.engine||!S.ctrl||!S.skin) return;
hookEngineRenderDiy();
const ns=global.PotePup,p=S.skin,dz=normalizeDiyZones(p.diyZones);
p.diyZones=dz;
const mouthOut=clone(p.mouth);
if (dz.enabled!==false&&dz.muzzle.style!=="none"&&dz.muzzle.syncLipCover!==false) {
const mc=dz.muzzle.color;
mouthOut.lipCoverColors=[shiftHex(mc,6),mc,shiftHex(mc,-6)];
} else if (S.baseLipCover&&(!p.mouth.lipCoverColors||p.mouth.lipCoverColors.length!==3)) {
mouthOut.lipCoverColors=S.baseLipCover.slice();
}
const resolvedIris=p.irisColor||(p.components&&p.components.irisColor)||(p.palette&&p.palette.irisColor)||(p.eyeStyle==="almond"?"#9E531D":null);
ns.BREEDS[LIVE_SKIN]={
id:LIVE_SKIN,name:p.name||"Custom",nameEn:p.nameEn||p.name||"Custom",
sizeClass:p.sizeClass||"M",badgeColor:p.badgeColor||"#E8B074",
...(resolvedIris?{ irisColor:resolvedIris }:{}),
proportions:clone(p.proportions),anchors:clone(p.anchors),
components:Object.assign({},clone(p.components||{}),{ eyeStyle:p.eyeStyle },resolvedIris?{ irisColor:resolvedIris }:{}),
palette:Object.assign({},clone(p.palette),resolvedIris?{ irisColor:resolvedIris }:{}),physics:clone(p.physics),
headphoneRig:buildAlignedHeadphoneRig(p.anchors,p.headphoneSpec),
diyZones:clone(dz)
};
ns.BREED_ASSETS[LIVE_SKIN]={
id:LIVE_SKIN,ink:p.palette.ink,legPrimary:p.palette.legPrimary,legShade:p.palette.legShade,
neckWarp:clone(p.neckWarp),nearMaskY:p.nearMaskY.slice(),mouth:mouthOut,face:{},
noseGeom:p.anchors.noseGeom?clone(p.anchors.noseGeom):undefined,
diyZones:clone(dz),
images:{ core:p.parts.core,tail:p.parts.tail,earLeft:p.parts.earLeft||null,earRight:p.parts.earRight||null },
placements:{ tail:clone(p.placements.tail),earLeft:p.parts.earLeft?clone(p.placements.earLeft):null,earRight:p.parts.earRight?clone(p.placements.earRight):null }
};
const finishSetBreed=()=>{
S.ctrl.setBreed(LIVE_SKIN);
injectLiveDiyOverlay();
};
const eng=S.engine;
if (reloadTex||!eng.coreCache[LIVE_SKIN]) {
const img=new Image();img.decoding="sync";
img.onload=()=>{
eng.coreCache[LIVE_SKIN]={ core:img,coreWithFace:null };
if (eng.coreRenderer) {
const cr=eng.coreRenderer,tk=LIVE_SKIN+":core";
if (cr.textures[tk]&&cr.gl) { try { cr.gl.deleteTexture(cr.textures[tk]);} catch (e) {} delete cr.textures[tk];}
cr.uploadTexture(tk,img);cr.invalidate();
}
finishSetBreed();
};
img.src=p.parts.core;
} else {
finishSetBreed();
}
}
function syncKbLive() {
if (!S.peripherals||!S.ctrl||!S.kb) return;
global.PotePup.KB_THEMES[LIVE_KB]=kbToRuntime(S.kb);
S.peripherals.setKbTheme(LIVE_KB);
S.peripherals.setRgbMode(S.kb.rgb.defaultMode||"off");
S.ctrl.setOptions({ kbTheme:LIVE_KB,rgbMode:S.kb.rgb.defaultMode||"off" });
}
function reloadPartImgs(onDone) {
let pend=0;
["core","tail","earLeft","earRight"].forEach((k)=>{
const uri=S.skin.parts[k];
if (!uri) { S.partImgs[k]=null;S.partDims[k]="";return;}
pend++;
loadImg(uri).then((im)=>{
S.partImgs[k]=im;S.partDims[k]=(im.naturalWidth||im.width)+"×"+(im.naturalHeight||im.height);
},()=>{ S.partImgs[k]=null;}).finally(()=>{
if (--pend===0) { renderPartSlots();drawCalCanvas();if (onDone) onDone();}
});
});
if (pend===0) { renderPartSlots();drawCalCanvas();if (onDone) onDone();}
}
function drawCalCanvas() {
const cv=$("cal-canvas");if (!cv||!S.skin) return;
const ctx=cv.getContext("2d");ctx.clearRect(0,0,DOG_SIZE,DOG_SIZE);
const drawP=(im,pl)=>{
if (!im||!pl) return;
ctx.save();
if (pl.rotDeg) { ctx.translate(pl.cx,pl.cy);ctx.rotate(pl.rotDeg*Math.PI/180);ctx.translate(-pl.cx,-pl.cy);}
ctx.drawImage(im,pl.x,pl.y,pl.w,pl.h);ctx.restore();
};
drawP(S.partImgs.tail,S.skin.placements.tail);
if (S.partImgs.core) ctx.drawImage(S.partImgs.core,0,0,DOG_SIZE,DOG_SIZE);
// Live 2.5D Muzzle & Brow preview directly on 416x416 calibration canvas
const dz=S.skin.diyZones;
if (dz&&dz.enabled!==false) {
const a=S.skin.anchors,m=S.skin.mouth;
if (dz.muzzle&&dz.muzzle.style!=="none") {
const mz=dz.muzzle,mg=getMuzzleGeom(a,m,mz);
ctx.save();ctx.translate(mg.cx,mg.cy);ctx.rotate(mg.rotDeg*Math.PI/180); ctx.scale(1, mg.ry/Math.max(1,mg.rx));
const rg=ctx.createRadialGradient(0,0,mg.rx*(1-clamp(mz.feather,0.08,0.92))*0.55,0,0,mg.rx*1.05);
const mc=hexToRgb(mz.color);
rg.addColorStop(0,`rgba(${mc.r},${mc.g},${mc.b},${mz.opacity})`);
rg.addColorStop(1,`rgba(${mc.r},${mc.g},${mc.b},0)`);
ctx.fillStyle=rg;ctx.beginPath();ctx.arc(0,0,mg.rx*1.05,0,Math.PI*2);ctx.fill();
ctx.restore();
}
if (dz.brows&&dz.brows.style!=="none") {
const br=dz.brows,sz=br.size||1,le=a.leftEye,re=a.rightEye;
const th=Math.atan2(re.cy-le.cy,re.cx-le.cx),nx=Math.sin(th),ny=-Math.cos(th);
ctx.save();ctx.fillStyle=br.color;ctx.globalAlpha=br.opacity;
[[le.cx+nx*(le.ry+7.5)+(br.offsetX||0),le.cy+ny*(le.ry+7.5)+(br.offsetY||0),5.2*sz,3.6*sz],
[re.cx+nx*(re.ry+7.0)+(br.offsetX||0),re.cy+ny*(re.ry+7.0)+(br.offsetY||0),4.5*sz,3.2*sz]].forEach((bp)=>{
ctx.beginPath();ctx.ellipse(bp[0],bp[1],bp[2],bp[3],th,0,Math.PI*2);ctx.fill();
});
ctx.restore();
}
}
drawP(S.partImgs.earLeft,S.skin.placements.earLeft);
drawP(S.partImgs.earRight,S.skin.placements.earRight);
renderCalSvg();
}
const stageToLocal=(pt)=>{
const bs=S.skin.proportions.bodyScale||1,bo=S.skin.proportions.bodyOffset||{ x:0,y:0 },bb=S.skin.anchors.bodyBase;
return { x:bb.x+(pt.x-DOG_X-bo.x-bb.x)/bs, y: bb.y+(pt.y-DOG_Y-bo.y-bb.y)/bs };
};
const localToStage=(lx,ly)=>{
const bs=S.skin.proportions.bodyScale||1,bo=S.skin.proportions.bodyOffset||{ x:0,y:0 },bb=S.skin.anchors.bodyBase;
return { x:r1(clamp(DOG_X+bo.x+bb.x+(lx-bb.x)*bs,0,540)),y:r1(clamp(DOG_Y+bo.y+bb.y+(ly-bb.y)*bs,0,472)) };
};
function drawHLine(svg,y,col,label,hid,dot) {
svgEl("line",{ x1:0,y1:y,x2:DOG_SIZE,y2:y,stroke:col,"stroke-width":dot?1.3:1.8,"stroke-dasharray":dot?"2 4":"6 4",class:"cal-line-handle","data-handle":hid },svg);
svgEl("line",{ x1:0,y1:y,x2:DOG_SIZE,y2:y,stroke:"transparent","stroke-width":10,class:"cal-line-handle","data-handle":hid },svg);
const px=dot?302:6,pw=dot?108:106;
svgEl("rect",{ x:px,y:y-9,width:pw,height:15,rx:4,fill:col,opacity:0.9,class:"cal-line-handle","data-handle":hid },svg);
svgEl("text",{ x:px+4,y:y+1.5,fill:"#FFF","font-size":9,"font-weight":700,"font-family":"ui-monospace,monospace",style:"pointer-events:none" },svg).textContent=label+" "+Math.round(y);
}
function renderCalSvg() {
const svg=$("cal-svg");if (!svg||!S.skin) return;
svg.textContent="";
const p=S.skin,a=p.anchors,m=p.mouth,badge=$("hp-align-readout");
if (S.showHpGuide) {
const rig=buildAlignedHeadphoneRig(a,p.headphoneSpec);
if (badge) { badge.hidden=false;badge.textContent="|Δθ| "+rig.alignment.deltaDeg.toFixed(2)+"°";}
const g=svgEl("g",{ opacity:0.92 },svg),b=rig.band;
svgEl("line",{ x1:a.leftEye.cx,y1:a.leftEye.cy,x2:a.rightEye.cx,y2:a.rightEye.cy,stroke:"#8B5CF6","stroke-width":1.4,"stroke-dasharray":"4 3" },g);
svgEl("line",{ x1:rig.nearCup.x,y1:rig.nearCup.y,x2:rig.farCup.x,y2:rig.farCup.y,stroke:"#F59E0B","stroke-width":1.5,"stroke-dasharray":"5 3" },g);
svgEl("path",{ d:`M${b.sx},${b.sy} C${b.c1x},${b.c1y} ${b.c2x},${b.c2y} ${b.ex},${b.ey}`,fill:"none",stroke:"#8B5CF6","stroke-width":8,"stroke-linecap":"round",opacity:0.45 },g);
[rig.nearCup,rig.farCup].forEach((cup,i)=>svgEl("ellipse",{
cx:cup.x,cy:cup.y,rx:cup.rx,ry:cup.ry,transform:`rotate(${cup.rot} ${cup.x} ${cup.y})`,
fill:i?"rgba(139,92,246,.16)":"rgba(139,92,246,.22)",stroke:"#7C3AED","stroke-width":2,"stroke-dasharray":i?"3 2":""
},g));
} else if (badge) badge.hidden=true;
if (!S.showGuides) return;
svgEl("rect",{ x:0,y:p.neckWarp.yTop,width:DOG_SIZE,height:Math.max(2,p.neckWarp.yBot-p.neckWarp.yTop),fill:"rgba(6,182,212,.10)" },svg);
drawHLine(svg,p.neckWarp.yTop,"#0891B2","neckWarp.yTop","neckTop",false);
drawHLine(svg,p.neckWarp.yBot,"#0891B2","neckWarp.yBot","neckBot",false);
drawHLine(svg,p.nearMaskY[0],"#9333EA","nearMaskY[0]","mask0",true);
drawHLine(svg,p.nearMaskY[1],"#9333EA","nearMaskY[1]","mask1",true);
[a.leftEye,a.rightEye].forEach((e)=>svgEl("ellipse",{ cx:e.cx,cy:e.cy,rx:e.rx,ry:e.ry,fill:"rgba(59,130,246,.2)",stroke:"#2563EB","stroke-width":1.6 },svg));
if (a.noseGeom) svgEl("ellipse",{ cx:a.noseGeom.cx,cy:a.noseGeom.cy,rx:a.noseGeom.rx,ry:a.noseGeom.ry,fill:"rgba(37,99,235,.18)",stroke:"#1D4ED8","stroke-width":1.6 },svg);
svgEl("path",{ d:`M${m.lx},${m.ly} Q${m.mx},${m.my} ${m.rx},${m.ry} Q${m.tipX - 2.4},${m.tipY + 4.6} ${m.tipX},${m.tipY}`,fill:"none",stroke:"#EC4899","stroke-width":2.2,"stroke-linecap":"round" },svg);
const nR=stageToLocal(a.nearRestStage),fR=stageToLocal(a.farRestStage);
svgEl("line",{ x1:a.nearShoulder.x,y1:a.nearShoulder.y,x2:nR.x,y2:nR.y,stroke:"#10B981","stroke-width":1.5,"stroke-dasharray":"4 3" },svg);
svgEl("line",{ x1:a.farShoulder.x,y1:a.farShoulder.y,x2:fR.x,y2:fR.y,stroke:"#059669","stroke-width":1.5,"stroke-dasharray":"4 3" },svg);
const hs=[
["leftEye",a.leftEye.cx,a.leftEye.cy,"#3B82F6","L-Eye",-26,-8],
["rightEye",a.rightEye.cx,a.rightEye.cy,"#3B82F6","R-Eye",9,-8],
["noseGeom",(a.noseGeom?a.noseGeom.cx:a.muzzleAnchor.x),(a.noseGeom?a.noseGeom.cy:a.muzzleAnchor.y),"#1D4ED8","Nose",10,-2],
["mouthL",m.lx,m.ly,"#EC4899","M-L",-22,9],["mouthM",m.mx,m.my,"#EC4899","M-M",-8,14],
["mouthR",m.rx,m.ry,"#EC4899","M-R",8,11],["mouthTip",m.tipX,m.tipY,"#DB2777","Tip",8,2],
["tongue",m.tonguePivotX,m.tonguePivotY,"#F43F5E","Tng",8,14],
["tailPivot",a.tailPivot.x,a.tailPivot.y,"#F59E0B","Tail",-26,-8],
["neckPivot",a.neckPivot.x,a.neckPivot.y,"#D97706","Neck",9,-6],
["bodyBase",a.bodyBase.x,a.bodyBase.y,"#B45309","Base",9,4],
["nearShoulder",a.nearShoulder.x,a.nearShoulder.y,"#10B981","NearSh",-44,-4],
["farShoulder",a.farShoulder.x,a.farShoulder.y,"#059669","FarSh",9,-4],
["nearRest",clamp(nR.x,8,408),clamp(nR.y,8,408),"#10B981","NearPaw",-46,12],
["farRest",clamp(fR.x,8,408),clamp(fR.y,8,408),"#059669","FarPaw",8,12]
];
if (p.parts.earLeft&&a.leftEarPivot) hs.push(["leftEarPivot",a.leftEarPivot.x,a.leftEarPivot.y,"#F59E0B","L-Ear",-32,-8]);
if (p.parts.earRight&&a.rightEarPivot) hs.push(["rightEarPivot",a.rightEarPivot.x,a.rightEarPivot.y,"#F59E0B","R-Ear",9,-8]);
const dz=p.diyZones;
if (dz&&dz.enabled!==false&&dz.muzzle&&dz.muzzle.style!=="none") {
const mz=dz.muzzle,mg=getMuzzleGeom(a,m,mz);
svgEl("ellipse",{ cx:mg.cx,cy:mg.cy,rx:mg.rx,ry:mg.ry,transform:`rotate(${mg.rotDeg} ${mg.cx} ${mg.cy})`,fill:"rgba(234,88,12,.10)",stroke:"#EA580C","stroke-width":1.7,"stroke-dasharray":"5 3",class:"cal-muzzle-ring" },svg);
hs.push(["muzzlePos",mg.cx,mg.cy,"#EA580C","2.5D-Snout",-30,16]);
hs.push(["muzzleSize",clamp(mg.cx+mg.rx,8,408),clamp(mg.cy+mg.ry*0.72,8,408),"#C2410C","Snout-R",8,4]);
}
hs.forEach((h)=>{
svgEl("circle",{ cx:h[1],cy:h[2],r:6.2,fill:h[3],stroke:"#FFF","stroke-width":2,class:"cal-handle","data-handle":h[0] },svg);
svgEl("text",{ x:h[1]+h[5],y:h[2]+h[6],fill:h[3],class:"cal-label" },svg).textContent=h[4];
});
}
function applyDrag(hid,x,y) {
const p=S.skin,a=p.anchors,m=p.mouth,cx=r1(clamp(x,2,414)),cy=r1(clamp(y,2,414));
const map={
leftEye:()=>{ a.leftEye.cx=cx;a.leftEye.cy=cy;},
rightEye:()=>{ a.rightEye.cx=cx;a.rightEye.cy=cy;},
noseGeom:()=>{ a.noseGeom=Object.assign({ rx:11,ry:9 },a.noseGeom||{},{ cx,cy });a.muzzleAnchor={ x:cx,y:cy,cy };},
mouthL:()=>{ m.lx=cx;m.ly=cy;},mouthM:()=>{ m.mx=cx;m.my=cy;},
mouthR:()=>{ m.rx=cx;m.ry=cy;},mouthTip:()=>{ m.tipX=cx;m.tipY=cy;},
tongue:()=>{ m.tonguePivotX=cx;m.tonguePivotY=cy;},
leftEarPivot:()=>{ if (a.leftEarPivot) { a.leftEarPivot.x=cx;a.leftEarPivot.y=cy;} },
rightEarPivot:()=>{ if (a.rightEarPivot) { a.rightEarPivot.x=cx;a.rightEarPivot.y=cy;} },
tailPivot:()=>{ a.tailPivot.x=cx;a.tailPivot.y=cy;},
neckPivot:()=>{ a.neckPivot.x=clamp(cx,40,380);a.neckPivot.y=clamp(cy,20,320);},
bodyBase:()=>{ a.bodyBase.x=cx;a.bodyBase.y=clamp(cy,100,414);},
nearShoulder:()=>{ a.nearShoulder.x=clamp(cx,40,400);a.nearShoulder.y=clamp(cy,80,414);},
farShoulder:()=>{ a.farShoulder.x=clamp(cx,40,414);a.farShoulder.y=clamp(cy,80,414);},
nearRest:()=>{ a.nearRestStage=localToStage(cx,cy);},farRest:()=>{ a.farRestStage=localToStage(cx,cy);},
neckTop:()=>{ p.neckWarp.yTop=Math.round(clamp(cy,20,p.neckWarp.yBot-8));},
neckBot:()=>{ p.neckWarp.yBot=Math.round(clamp(cy,p.neckWarp.yTop+8,390));},
mask0:()=>{ p.nearMaskY[0]=Math.round(clamp(cy,100,p.nearMaskY[1]-6));},
mask1:()=>{ p.nearMaskY[1]=Math.round(clamp(cy,p.nearMaskY[0]+6,400));},
muzzlePos:()=>{
const mz=p.diyZones.muzzle,mg=getMuzzleGeom(a,m,mz);
mz.offsetX=r1(clamp(cx-mg.baseX,-55,55));mz.offsetY=r1(clamp(cy-mg.baseY,-55,55));
},
muzzleSize:()=>{
const mz=p.diyZones.muzzle,mg=getMuzzleGeom(a,m,mz);
mz.rx=r1(clamp(Math.abs(cx-mg.cx),10,68));mz.ry=r1(clamp(Math.abs(cy-mg.cy)/0.72,8,58));
}
};
if (map[hid]) map[hid]();
$("anchor-status-readout").textContent=`${hid} -> (${cx.toFixed(1)}, ${cy.toFixed(1)})`;
if (hid==="muzzlePos"||hid==="muzzleSize") { drawCalCanvas();renderDiyStudio();} else renderCalSvg();
renderInspector();syncSkinLive(false);runValidation();
}
function autoSampleFur(silent) {
const im=S.partImgs.core;if (!im) return;
const c=document.createElement("canvas");
c.width=im.naturalWidth||im.width;c.height=im.naturalHeight||im.height;
const ctx=c.getContext("2d");ctx.drawImage(im,0,0);
const sh=S.skin.anchors.nearShoulder,m=S.skin.mouth;
const leg=sampleCanvas(ctx,c.width,c.height,sh.x,sh.y+8,5);
if (leg) { S.skin.palette.legPrimary=leg;S.skin.palette.legShade=shiftHex(leg,-18);}
const l0=sampleCanvas(ctx,c.width,c.height,m.lx,m.ly-5,3);
const l1=sampleCanvas(ctx,c.width,c.height,m.mx,m.my-6,3);
const l2=sampleCanvas(ctx,c.width,c.height,m.rx,m.ry-5,3);
if (l0&&l1&&l2) S.skin.mouth.lipCoverColors=[l0,l1,l2];
renderDogPalette();syncSkinLive(false);runValidation();
if (!silent) toast(t("toastSampled"));
}
function setPickMode(target) {
S.pickTarget=S.pickTarget===target?null:target;
$$("[data-pick-target]").forEach((b)=>b.classList.toggle("active",b.getAttribute("data-pick-target")===S.pickTarget));
$("cal-board").classList.toggle("picking",!!S.pickTarget);
const ban=$("cal-pick-banner");
if (S.pickTarget) {
const m={ legPrimary:t("pickLeg1"),legShade:t("pickLeg2"),lip:t("pickLip") };
ban.textContent=t("pickPrompt",{ label:m[S.pickTarget]||S.pickTarget });
ban.hidden=false;
} else ban.hidden=true;
}
function makeSlider(lbl,val,min,max,step,onChg) {
const row=el("div","ws-slider-row"),top=el("div","ws-slider-top",null,row);
el("span","",lbl,top);
const num=el("input","",null,top);num.type="number";num.min=min;num.max=max;num.step=step;num.value=r2(val);
const rng=el("input","",null,row);rng.type="range";rng.min=min;rng.max=max;rng.step=step;rng.value=val;
rng.oninput=()=>{ const v=parseFloat(rng.value);num.value=r2(v);onChg(v);};
num.onchange=()=>{ const v=clamp(parseFloat(num.value)||0,min,max);num.value=r2(v);rng.value=v;onChg(v);};
return row;
}
function makeColorChip(lbl,val,onChg) {
const wrap=el("label","ws-color-chip");el("span","",lbl,wrap);
const box=el("div","ws-swatch-in",null,wrap);
const col=el("input","",null,box);col.type="color";col.value=toHex6(val);
const txt=el("input","",null,box);txt.type="text";txt.maxLength=9;txt.spellcheck=false;txt.value=toHex6(val);
col.oninput=()=>{ const v=col.value.toUpperCase();txt.value=v;onChg(v);};
txt.onchange=()=>{ const v=txt.value.trim().toUpperCase();if (/^#[0-9A-F]{6}$/.test(v)) { col.value=v;txt.value=v;onChg(v);} };
return wrap;
}
function updateIdWarn(elId,id,blockedList) {
const w=$(elId);
if (blockedList.indexOf(id)!==-1) { w.textContent=t("idBuiltinWarn",{ id });w.hidden=false;}
else if (!/^[a-z0-9_-]{2,32}$/.test(id)) { w.textContent=t("idRegexWarn");w.hidden=false;}
else w.hidden=true;
}
function renderPartSlots() {
const host=$("part-slots");if (!host||!S.skin) return;
host.textContent="";
[["core","partCore",0],["tail","partTail",0],["earLeft","partEarL",1],["earRight","partEarR",1]].forEach(([k,lk,opt])=>{
const uri=S.skin.parts[k];
const card=el("div","ws-part-slot"+(S.selPart===k?" active":""),null,host);
const th=el("div","ws-part-thumb",null,card);
if (uri) { const im=el("img","",null,th);im.src=uri;im.alt=k;}
else el("span","ws-part-empty",t("emptyEar"),th);
const meta=el("div","ws-part-meta",null,card);
el("span","ws-part-name",t(lk),meta);
el("span","ws-part-dim",S.partDims[k]||(uri?"PNG":"null"),meta);
const btns=el("div","ws-part-btns",null,card);
const up=el("button","",t("btnUpload"),btns);up.type="button";
up.onclick=(ev)=>{ ev.stopPropagation();S.uploadPart=k;$("input-part-file").click();};
if (opt&&uri) {
const clr=el("button","danger",t("btnClear"),btns);clr.type="button";
clr.onclick=(ev)=>{
ev.stopPropagation();
S.rawParts[k]=null;S.rawPartImgs[k]=null;S.tintedParts[k]=null;S.importedBakedSig=null;
S.skin.parts[k]=null;S.skin.placements[k]=null;
if (k==="earLeft") S.skin.anchors.leftEarPivot=null;
if (k==="earRight") S.skin.anchors.rightEarPivot=null;
reloadPartImgs();renderInspector();syncSkinLive(false);runValidation();
};
}
card.onclick=()=>{ S.selPart=k;renderPartSlots();renderPartPlacement();};
card.ondragover=(ev)=>{ ev.preventDefault();ev.stopPropagation();card.classList.add("dragover");};
card.ondragleave=()=>card.classList.remove("dragover");
card.ondrop=(ev)=>{
ev.preventDefault();ev.stopPropagation();card.classList.remove("dragover");
const f=ev.dataTransfer&&ev.dataTransfer.files&&ev.dataTransfer.files[0];
if (f) handlePartUpload(k,f);
};
});
renderPartPlacement();
}
function handlePartUpload(k,file) {
const fr=new FileReader();
fr.onload=()=>{
const uri=String(fr.result||"");
if (!/^data:image\/(png|webp);base64,/.test(uri)) { toast("PNG / WebP only");return;}
S.rawParts[k]=uri;S.rawPartImgs[k]=null;S.importedBakedSig=null;
if (k==="earLeft"&&!S.skin.placements.earLeft) { S.skin.placements.earLeft={ x:188,y:46,w:66,h:100,cx:221,cy:96,rotDeg:0 };S.skin.anchors.leftEarPivot={ x:230,y:66 };}
if (k==="earRight"&&!S.skin.placements.earRight) { S.skin.placements.earRight={ x:308,y:22,w:65,h:102,cx:340.5,cy:73,rotDeg:-4 };S.skin.anchors.rightEarPivot={ x:326,y:42 };}
rebuildTintedParts(()=>{ renderInspector();});
};
fr.readAsDataURL(file);
}
function renderPartPlacement() {
const host=$("part-place-fields"),k=S.selPart;
host.textContent="";
if (k==="core") {
$("part-sel-title").textContent=t("corePropsTitle");
const pr=S.skin.proportions;if (!pr.bodyOffset) pr.bodyOffset={ x:0,y:0 };
[
["bodyScale",pr.bodyScale,0.6,1.35,0.01,(v)=>{ pr.bodyScale=v;}],
["pawWidth",pr.pawWidthScale,0.65,1.4,0.01,(v)=>{ pr.pawWidthScale=v;}],
["offsetX",pr.bodyOffset.x,-90,90,1,(v)=>{ pr.bodyOffset.x=v;}],
["offsetY",pr.bodyOffset.y,-90,90,1,(v)=>{ pr.bodyOffset.y=v;}]
].forEach((f)=>host.appendChild(makeSlider(f[0],f[1],f[2],f[3],f[4],(v)=>{ f[5](v);renderCalSvg();syncSkinLive(false);runValidation();})));
return;
}
$("part-sel-title").textContent=t("partPlaceTitle",{ part:k });
const pl=S.skin.placements[k];
if (!pl||!S.skin.parts[k]) { el("div","ws-part-empty",t("emptyEar"),host);return;}
[
["x",pl.x,-80,420,0.5,(v)=>{ pl.x=v;pl.cx=r2(pl.x+pl.w*0.5);}],
["y",pl.y,-80,420,0.5,(v)=>{ pl.y=v;pl.cy=r2(pl.y+pl.h*0.5);}],
["w",pl.w,16,260,0.5,(v)=>{ pl.w=v;pl.cx=r2(pl.x+pl.w*0.5);}],
["h",pl.h,16,280,0.5,(v)=>{ pl.h=v;pl.cy=r2(pl.y+pl.h*0.5);}],
["rotDeg",pl.rotDeg||0,-60,60,0.5,(v)=>{ pl.rotDeg=v;}]
].forEach((f)=>host.appendChild(makeSlider(f[0],f[1],f[2],f[3],f[4],(v)=>{ f[5](v);drawCalCanvas();syncSkinLive(false);runValidation();})));
}
function renderDogPalette() {
const host=$("dog-palette-grid"),pal=S.skin.palette,lips=S.skin.mouth.lipCoverColors;
host.textContent="";
[
["ink 描边",pal,"ink"],["legPrimary 腿主色",pal,"legPrimary"],["legShade 腿阴影",pal,"legShade"],
["eyeFill 瞳色",pal,"eyeFill"],["nose 鼻头",pal,"nose"],["tongueTop 舌头",pal,"tongueTop"],
["lip[0] 左上唇",lips,0],["lip[1] 中上唇",lips,1],["lip[2] 右上唇",lips,2],["oralCavity 口腔",pal,"oralCavity"]
].forEach(([l,o,k])=>host.appendChild(makeColorChip(l,o[k],(v)=>{ o[k]=v;syncSkinLive(false);runValidation();})));
}
function renderInspector() {
const host=$("inspector-body"),p=S.skin,a=p.anchors,m=p.mouth;
host.textContent="";
const addGrp=(title,rows)=>{
const g=el("div","ws-insp-group",null,host);el("h3","",title,g);
const grid=el("div","ws-num-grid",null,g);
rows.forEach(([lbl,obj,key,min,max,step,extra])=>{
const cell=el("label","ws-num-cell",null,grid);el("span","",lbl,cell);
const inp=el("input","",null,cell);inp.type="number";inp.min=min;inp.max=max;inp.step=step;inp.value=r2(obj?obj[key]:0);
inp.onchange=()=>{
if (!obj) return;
const v=clamp(parseFloat(inp.value)||0,min,max);
obj[key]=extra?extra(v):v;
inp.value=r2(obj[key]);
renderCalSvg();syncSkinLive(false);runValidation();
};
});
};
if (S.inspTab==="face") {
addGrp("leftEye",[["cx",a.leftEye,"cx",0,416,0.5],["cy",a.leftEye,"cy",0,416,0.5],["rx",a.leftEye,"rx",2,40,0.2],["ry",a.leftEye,"ry",2,40,0.2]]);
addGrp("rightEye",[["cx",a.rightEye,"cx",0,416,0.5],["cy",a.rightEye,"cy",0,416,0.5],["rx",a.rightEye,"rx",2,40,0.2],["ry",a.rightEye,"ry",2,40,0.2]]);
const ng=a.noseGeom||(a.noseGeom={ cx:a.muzzleAnchor.x,cy:a.muzzleAnchor.y,rx:11,ry:9 });
addGrp("noseGeom",[["cx",ng,"cx",0,416,0.5,(v)=>(a.muzzleAnchor.x=v)],["cy",ng,"cy",0,416,0.5,(v)=>(a.muzzleAnchor.y=a.muzzleAnchor.cy=v)],["rx",ng,"rx",2,35,0.2],["ry",ng,"ry",2,35,0.2]]);
addGrp("mouth & tongue",[["lx",m,"lx",0,416,0.5],["ly",m,"ly",0,416,0.5],["mx",m,"mx",0,416,0.5],["my",m,"my",0,416,0.5],["rx",m,"rx",0,416,0.5],["ry",m,"ry",0,416,0.5],["tngX",m,"tonguePivotX",0,416,0.5],["tngY",m,"tonguePivotY",0,416,0.5]]);
} else if (S.inspTab==="limbs") {
addGrp("Ear & Tail Pivots",[["tail.x",a.tailPivot,"x",-20,416,0.5],["tail.y",a.tailPivot,"y",0,416,0.5],["earL.x",a.leftEarPivot,"x",0,416,0.5],["earL.y",a.leftEarPivot,"y",0,416,0.5],["earR.x",a.rightEarPivot,"x",0,416,0.5],["earR.y",a.rightEarPivot,"y",0,416,0.5]]);
addGrp("Shoulders & Rest Stage",[["nearSh.x",a.nearShoulder,"x",40,400,0.5],["nearSh.y",a.nearShoulder,"y",80,416,0.5],["farSh.x",a.farShoulder,"x",40,416,0.5],["farSh.y",a.farShoulder,"y",80,416,0.5],["nearPaw.x",a.nearRestStage,"x",0,540,0.5],["nearPaw.y",a.nearRestStage,"y",0,472,0.5],["farPaw.x",a.farRestStage,"x",0,540,0.5],["farPaw.y",a.farRestStage,"y",0,472,0.5]]);
} else if (S.inspTab==="warp") {
addGrp("neckWarp & nearMaskY",[["yTop",p.neckWarp,"yTop",10,380,1,(v)=>Math.min(v,p.neckWarp.yBot-5)],["yBot",p.neckWarp,"yBot",20,400,1,(v)=>Math.max(v,p.neckWarp.yTop+5)],["mask[0]",p.nearMaskY,0,80,390,1,(v)=>Math.min(v,p.nearMaskY[1]-5)],["mask[1]",p.nearMaskY,1,90,410,1,(v)=>Math.max(v,p.nearMaskY[0]+5)],["neck.x",a.neckPivot,"x",40,380,1],["neck.y",a.neckPivot,"y",20,320,1]]);
const hs=p.headphoneSpec||(p.headphoneSpec={ uCenter:-4.5,vCup:-15,halfSpan:73,archV:52.5 });
addGrp("headphoneSpec",[["uCenter",hs,"uCenter",-100,100,0.5],["vCup",hs,"vCup",-100,100,0.5],["halfSpan",hs,"halfSpan",25,140,0.5],["archV",hs,"archV",15,140,0.5]]);
} else {
const ph=p.physics;
addGrp("earSpring & tail",[["ear.omega",ph.earSpring,"omega",4,30,0.2],["ear.maxDeg",ph.earSpring,"maxDeg",0,35,0.5],["tail.Hz",ph.tail,"idleHz",0.2,4,0.05],["tail.amp",ph.tail,"idleAmpDeg",0,35,0.5]]);
addGrp("head & personality",[["maxYaw",ph.head,"maxYawDeg",5,40,0.5],["maxPitch",ph.head,"maxPitchDownDeg",5,40,0.5],["smileLift",ph.personality,"closedSmileLift",-3,4,0.1],["pawSquash",ph.personality,"heavyPawSquash",0.6,1.6,0.05]]);
}
}
function renderKbStudio() {
const kb=S.kb;if (!kb) return;
$("kb-id").value=kb.id||"";$("kb-name").value=kb.name||"";$("kb-name-en").value=kb.nameEn||"";
updateIdWarn("kb-id-warn",kb.id||"",global.PotePupSkinLoader.LIMITS.reservedKbThemes);
const fill=(id,rows)=>{
const h=$(id);h.textContent="";
rows.forEach(([l,v,set])=>h.appendChild(makeColorChip(l,v,(nv)=>{ set(nv);syncKbLive();runValidation();})));
};
fill("kb-colors-case",[
["case.top 顶面",firstCol(kb.case.top),(v)=>{ kb.case.top=grad3(v);}],
["wallLeft 左壁",firstCol(kb.case.wallLeft),(v)=>{ kb.case.wallLeft=grad3(v);}],
["wallFront 前壁",firstCol(kb.case.wallFront),(v)=>{ kb.case.wallFront=grad3(v);}],
["border 边框",kb.case.border,(v)=>{ kb.case.border=kb.plate.border=v;}],
["plate 定位板",firstCol(kb.plate.fill),(v)=>{ kb.plate.fill=grad3(v);}],
["feet 脚垫",kb.case.feet||kb.case.border,(v)=>{ kb.case.feet=v;}]
]);
const capRows=(g)=>[["top 顶面","top"],["topLit 按下亮","topLit"],["leftWall 左壁","leftWall"],["frontWall 前壁","frontWall"],["wallLit 亮壁","wallLit"],["legend 字符","legend"]].map(([l,k])=>[l,g[k],(v)=>{ g[k]=v;}]);
fill("kb-colors-alpha",capRows(kb.keycaps.alpha));
fill("kb-colors-mod",capRows(kb.keycaps.mod));
fill("kb-colors-accent",capRows(kb.keycaps.accent));
fill("kb-colors-mouse",[
["mouse.top 顶盖",firstCol(kb.mouse.top),(v)=>{ kb.mouse.top=grad5(v);}],
["skirt 侧裙",firstCol(kb.mouse.skirt),(v)=>{ kb.mouse.skirt=grad3(v);}],
["wheel 滚轮",firstCol(kb.mouse.wheel),(v)=>{ kb.mouse.wheel=grad3(v);}],
["border 边框",kb.mouse.border,(v)=>{ kb.mouse.border=v;}]
]);
$$("[data-kb-rgb]").forEach((b)=>b.classList.toggle("active",b.getAttribute("data-kb-rgb")===(kb.rgb.defaultMode||"off")));
const rc=toHex6(kb.rgb.glowColor,"#FF8C42");
$("kb-rgb-color").value=$("kb-rgb-hex").value=rc;
$("kb-rgb-bright").value=kb.rgb.brightness ?? 0.85;$("lbl-rgb-bright").textContent=Number($("kb-rgb-bright").value).toFixed(2);
$("kb-rgb-speed").value=kb.rgb.speed ?? 1.1;$("lbl-rgb-speed").textContent=Number($("kb-rgb-speed").value).toFixed(1);
}
function renderDiyStudio() {
const p=S.skin;if (!p) return;
if (!p.diyZones) p.diyZones=makeDefaultDiyZones();
const dz=p.diyZones,pal=p.palette,touch=(cal)=>{ S.activePreset=null;if (cal) drawCalCanvas();syncSkinLive(false);renderDiyPillsOnly();runValidation();};
const badge=$("diy-active-badge"),mBtn=$("btn-diy-master");
if (badge) badge.textContent=t("diyCountBadge",{ n:countActiveDiyZones(dz) });
if (mBtn) { mBtn.classList.toggle("active",dz.enabled!==false);mBtn.textContent=t(dz.enabled!==false?"btnDiyEnabled":"btnDiyDisabled");}
$$("[data-diy-preset]").forEach((b)=>b.classList.toggle("active",b.getAttribute("data-diy-preset")===S.activePreset));
$$("[data-diy-tab]").forEach((b)=>b.classList.toggle("active",b.getAttribute("data-diy-tab")===S.diyTab));
const mkStyles=(host,cur,attr,rows,setFn)=>{
const bar=el("div","ws-diy-styles",null,host);
rows.forEach(([st,lk])=>{
const b=el("button","ws-chip ws-chip-sm"+(cur===st?" active":""),t(lk),bar);
b.type="button";b.setAttribute(attr,st);b.onclick=()=>{ S.activePreset=null;setFn(st);syncAllDiy(false);};
});
};
const pillsHost=$("diy-zone-pills");
if (pillsHost) {
pillsHost.textContent="";
[
["muzzle","znMuzzle","muzzle",dz.muzzle.color,dz.muzzle.style!=="none",()=>{ dz.muzzle.style=dz.muzzle.style==="none"?"soft_mask":"none";syncAllDiy(false);}],
["brows","znBrows","face",dz.brows.color,dz.brows.style!=="none",()=>{ dz.brows.style=dz.brows.style==="none"?"pip_dots":"none";syncAllDiy(false);}],
["cheeks","znCheeks","face",dz.cheeks.color,dz.cheeks.style!=="none",()=>{ dz.cheeks.style=dz.cheeks.style==="none"?"soft_blush":"none";syncAllDiy(false);}],
["eyes","znEyes","face",dz.eyes.leftColor||pal.eyeFill,!!(dz.eyes.leftColor||dz.eyes.rightColor),()=>{
if (dz.eyes.leftColor||dz.eyes.rightColor) dz.eyes.leftColor=dz.eyes.rightColor=null;
else { dz.eyes.leftColor="#2EA8E6";dz.eyes.rightColor="#D9821E";}
syncAllDiy(false);
}],
...FUR_KEYS.map((fk)=>[fk,"zn"+fk[0].toUpperCase()+fk.slice(1),"fur",dz.furZones[fk].color,dz.furZones[fk].enabled,()=>{ dz.furZones[fk].enabled=!dz.furZones[fk].enabled;S.importedBakedSig=null;syncAllDiy(true);}]),
["pawSocks","znPawSocks","limbs",dz.pawSocks.color,dz.pawSocks.enabled,()=>{ dz.pawSocks.enabled=!dz.pawSocks.enabled;syncAllDiy(false);}],
["limbsInk","znLimbsInk","limbs",pal.legPrimary,true,null]
].forEach(([zk,lk,tab,col,isOn,toggleFn])=>{
const btn=el("button","ws-zone-pill"+(isOn?" enabled":"")+(S.selZone===zk?" selected":""),null,pillsHost);
btn.type="button";btn.setAttribute("data-zone-pill",zk);
const dot=el("i","ws-zone-dot",null,btn);
dot.style.background=(zk==="eyes"&&dz.eyes.leftColor&&dz.eyes.rightColor&&dz.eyes.leftColor!==dz.eyes.rightColor)?`linear-gradient(135deg,${dz.eyes.leftColor} 50%,${dz.eyes.rightColor} 50%)`:col;
el("span","",t(lk),btn);
if (toggleFn) el("span","ws-zone-state",isOn?"●":"○",btn);
btn.onclick=()=>{ S.activePreset=null;const ws=S.selZone===zk;S.selZone=zk;S.diyTab=tab;if (toggleFn&&(!isOn||ws)) toggleFn();else renderDiyStudio();};
});
}
const body=$("diy-editor-body");if (!body) return;
body.textContent="";
const mkChk=(parent,val,lk,fn,id)=>{
const w=el("label","ws-chk-lbl",null,parent),c=el("input","",null,w);
c.type="checkbox";c.checked=!!val;if (id) c.id=id;el("span","",t(lk),w);c.onchange=()=>fn(c.checked,c);return c;
};
if (S.diyTab==="muzzle") {
const mz=dz.muzzle,box=el("div","ws-diy-box",null,body),hd=el("div","ws-diy-box-head",null,box);
el("strong","",t("znMuzzle")+" (muzzle)",hd);
mkChk(hd,mz.syncLipCover!==false,"mzSyncLip",(v)=>{ mz.syncLipCover=v;S.activePreset=null;syncAllDiy(false);});
mkStyles(box,mz.style,"data-muzzle-style",[["none","mzNone"],["soft_mask","mzSoft"],["snout_patch","mzSnout"],["bridge_mask","mzBridge"]],(st)=>{ mz.style=st;S.selZone="muzzle";});
const cRow=el("div","ws-diy-grid2",null,box);
cRow.appendChild(makeColorChip(t("mzColor"),mz.color,(v)=>{ mz.color=v;touch(1);}));
cRow.appendChild(makeColorChip(t("mzBridgeCol"),mz.bridgeColor,(v)=>{ mz.bridgeColor=v;touch(1);}));
const sGrid=el("div","ws-diy-grid3",null,box);
[["rx",mz.rx,10,68,0.5,"rx"],["ry",mz.ry,8,58,0.5,"ry"],["offsetX",mz.offsetX,-55,55,0.5,"offsetX"],["offsetY",mz.offsetY,-55,55,0.5,"offsetY"],[t("mzFeather"),mz.feather,0.05,0.95,0.02,"feather"],[t("mzParallax"),mz.parallax,0.75,1.65,0.02,"parallax"],[t("mzOpacity"),mz.opacity,0.15,1,0.02,"opacity"]].forEach((f)=>sGrid.appendChild(makeSlider(f[0],f[1],f[2],f[3],f[4],(v)=>{ mz[f[5]]=v;touch(1);})));
el("p","ws-card-sub",t("mzCanvasTip"),box);
} else if (S.diyTab==="face") {
const br=dz.brows,ck=dz.cheeks,ey=dz.eyes,g2=el("div","ws-diy-grid2",null,body);
const bBox=el("div","ws-diy-box",null,g2);el("strong","",t("znBrows"),el("div","ws-diy-box-head",null,bBox));
mkStyles(bBox,br.style,"data-brow-style",[["none","brNone"],["pip_dots","brPips"],["arch_brows","brArch"]],(st)=>{ br.style=st;S.selZone="brows";});
bBox.appendChild(makeColorChip(t("znBrows"),br.color,(v)=>{ br.color=v;touch(1);}));
const bSl=el("div","ws-diy-grid2",null,bBox);
[[t("lblSize"),br.size,0.4,2,0.05,"size"],[t("mzOpacity"),br.opacity,0.15,1,0.02,"opacity"],["offsetX",br.offsetX,-30,30,0.5,"offsetX"],["offsetY",br.offsetY,-30,30,0.5,"offsetY"]].forEach((f)=>bSl.appendChild(makeSlider(f[0],f[1],f[2],f[3],f[4],(v)=>{ br[f[5]]=v;touch(1);})));
const cBox=el("div","ws-diy-box",null,g2);el("strong","",t("znCheeks"),el("div","ws-diy-box-head",null,cBox));
mkStyles(cBox,ck.style,"data-cheek-style",[["none","ckNone"],["soft_blush","ckBlush"],["cheek_patch","ckPatch"]],(st)=>{ ck.style=st;S.selZone="cheeks";});
cBox.appendChild(makeColorChip(t("znCheeks"),ck.color,(v)=>{ ck.color=v;touch(0);}));
const cSl=el("div","ws-diy-grid2",null,cBox);
[[t("lblSize"),ck.size,0.4,2,0.05,"size"],[t("mzOpacity"),ck.opacity,0.1,1,0.02,"opacity"]].forEach((f)=>cSl.appendChild(makeSlider(f[0],f[1],f[2],f[3],f[4],(v)=>{ ck[f[5]]=v;touch(0);})));
const eBox=el("div","ws-diy-box",null,body),eHd=el("div","ws-diy-box-head",null,eBox);
el("strong","",t("znEyes")+" · Nose & Tongue",eHd);
mkChk(eHd,ey.leftColor||ey.rightColor,"lblHetero",(on)=>{ if (on) { ey.leftColor=ey.leftColor||"#2EA8E6";ey.rightColor=ey.rightColor||"#D9821E";} else ey.leftColor=ey.rightColor=null;S.activePreset=null;syncAllDiy(false);});
const eGrid=el("div","ws-diy-grid3",null,eBox);
if (ey.leftColor||ey.rightColor) {
eGrid.appendChild(makeColorChip(t("lblEyeL"),ey.leftColor||pal.eyeFill,(v)=>{ ey.leftColor=v;touch(0);}));
eGrid.appendChild(makeColorChip(t("lblEyeR"),ey.rightColor||pal.eyeFill,(v)=>{ ey.rightColor=v;touch(0);}));
} else eGrid.appendChild(makeColorChip(t("lblEyeBase"),pal.eyeFill,(v)=>{ pal.eyeFill=v;renderDogPalette();touch(0);}));
if (p.eyeStyle==="almond"||p.irisColor) {
eGrid.appendChild(makeColorChip(t("lblIrisAmber"),p.irisColor||"#9E531D",(v)=>{
p.irisColor=v;if (p.components) p.components.irisColor=v;if (p.palette) p.palette.irisColor=v;
if ($("dog-iris-color")) $("dog-iris-color").value=toHex6(v,"#9E531D");
touch(0);
}));
}
eGrid.appendChild(makeColorChip(t("lblNoseCol"),pal.nose,(v)=>{ pal.nose=v;renderDogPalette();touch(0);}));
eGrid.appendChild(makeColorChip(t("lblTongueCol"),pal.tongueTop,(v)=>{ pal.tongueTop=v;pal.tongueBottom=shiftHex(v,-20);renderDogPalette();touch(0);}));
} else if (S.diyTab==="fur") {
const fGrid=el("div","ws-fur-grid",null,body);
FUR_KEYS.forEach((fk)=>{
const z=dz.furZones[fk],lk="zn"+fk[0].toUpperCase()+fk.slice(1);
const card=el("div","ws-fur-card"+(z.enabled?" on":"")+(S.selZone===fk?" sel":""),null,fGrid);
card.setAttribute("data-fur-card",fk);
const top=el("div","ws-fur-top",null,card),chk=mkChk(top,z.enabled,lk,(on)=>{ z.enabled=on;S.selZone=fk;S.activePreset=null;S.importedBakedSig=null;syncAllDiy(true);});
chk.setAttribute("data-fur-toggle",fk);
const sw=el("input","ws-mini-color",null,top);sw.type="color";sw.value=toHex6(z.color);sw.setAttribute("data-fur-color",fk);
const bumpFur=()=>{ if (!z.enabled) { z.enabled=true;chk.checked=true;card.classList.add("on");} S.activePreset=null;S.importedBakedSig=null;renderDiyPillsOnly();scheduleRetint();};
sw.oninput=()=>{ z.color=sw.value.toUpperCase();S.selZone=fk;bumpFur();};
card.appendChild(makeSlider(t("lblStrength"),z.strength,0.1,1,0.02,(v)=>{ z.strength=v;bumpFur();}));
if (fk==="backSaddle") card.appendChild(makeSlider(t("lblDepth"),z.depth ?? 0.52,0.2,0.85,0.02,(v)=>{ z.depth=v;bumpFur();}));
if (fk==="tailTip") card.appendChild(makeSlider(t("lblRatio"),z.ratio ?? 0.38,0.12,0.78,0.02,(v)=>{ z.ratio=v;bumpFur();}));
});
} else if (S.diyTab==="limbs") {
const ps=dz.pawSocks,box=el("div","ws-diy-box",null,body),hd=el("div","ws-diy-box-head",null,box);
el("strong","",t("znPawSocks")+" & "+t("znLimbsInk"),hd);
const sChk=mkChk(hd,ps.enabled,"lblSockOn",(on)=>{ ps.enabled=on;S.selZone="pawSocks";S.activePreset=null;syncAllDiy(false);},"chk-paw-socks");
const cGrid=el("div","ws-diy-grid2",null,box);
cGrid.appendChild(makeColorChip(t("lblSockCol"),ps.color,(v)=>{ ps.color=v;if (!ps.enabled) ps.enabled=true;renderDiyStudio();touch(0);}));
cGrid.appendChild(makeSlider(t("lblSockLen"),ps.length,0.12,0.75,0.02,(v)=>{ ps.length=v;if (!ps.enabled) { ps.enabled=true;sChk.checked=true;} touch(0);}));
const lGrid=el("div","ws-diy-grid3",null,box);
[[t("pickLeg1")+" legPrimary","legPrimary"],[t("pickLeg2")+" legShade","legShade"],["ink 描边色","ink"]].forEach(([l,k])=>lGrid.appendChild(makeColorChip(l,pal[k],(v)=>{ pal[k]=v;renderDogPalette();touch(0);})));
}
}
function renderDiyPillsOnly() {
const badge=$("diy-active-badge");
if (badge&&S.skin) badge.textContent=t("diyCountBadge",{ n:countActiveDiyZones(S.skin.diyZones) });
$$("[data-diy-preset]").forEach((b)=>b.classList.toggle("active",b.getAttribute("data-diy-preset")===S.activePreset));
}
function syncAllDiy(needRetint,onDone) {
renderDiyStudio();drawCalCanvas();
if (needRetint) return rebuildTintedParts(onDone);
syncSkinLive(false);runValidation();
if (onDone) onDone();
return Promise.resolve();
}
function applyDiyPreset(presetId) {
if (!S.skin) return Promise.resolve(false);
S.importedBakedSig=null;
if (presetId==="reset") {
S.activePreset=null;
S.skin.diyZones=makeDefaultDiyZones();
if (S.basePalette) Object.assign(S.skin.palette,clone(S.basePalette));
if (S.baseLipCover) S.skin.mouth.lipCoverColors=S.baseLipCover.slice();
renderDogPalette();renderDiyStudio();
return rebuildTintedParts(()=>{ toast(t("toastDiyReset"));}).then(()=>true);
}
const pr=DIY_PRESETS[presetId];
if (!pr) return Promise.resolve(false);
S.activePreset=presetId;
if (S.basePalette) Object.assign(S.skin.palette,clone(S.basePalette));
if (pr.pal) Object.assign(S.skin.palette,clone(pr.pal));
S.skin.diyZones=normalizeDiyZones(clone(pr.zones));
renderDogPalette();renderDiyStudio();
return rebuildTintedParts(()=>{ toast(t("toastPresetApplied",{ name:t(pr.labelKey) }));}).then(()=>true);
}
function runValidation() {
const ld=global.PotePupSkinLoader;if (!ld) return null;
const isKb=S.view==="kb",res=isKb?ld.validateKbThemePack(S.kb):ld.validateSkinPack(S.skin);
if (!isKb&&S.skin&&S.skin.diyZones!==undefined) {
const dz=S.skin.diyZones;
if (!dz||typeof dz!=="object"||Array.isArray(dz)) res.errors.push({ code:"INVALID_DIY",path:"$.diyZones",message:"diyZones must be an object." });
else if (dz.muzzle&&!MUZZLE_STYLES.includes(dz.muzzle.style)) res.errors.push({ code:"INVALID_MUZZLE_STYLE",path:"$.diyZones.muzzle.style",message:"Invalid muzzle style." });
res.valid=res.errors.length===0;
}
const pill=$("pill-valid-status"),box=$("valid-box"),list=$("valid-errors");
pill.classList.toggle("ok",res.valid);pill.classList.toggle("err",!res.valid);
box.classList.toggle("ok",res.valid);box.classList.toggle("err",!res.valid);
$("lbl-valid-short").textContent=res.valid?t("validOkShort"):t("validErrShort",{ n:res.errors.length });
$("valid-icon").textContent=res.valid?"✓":"!";
$("valid-msg").textContent=res.valid?t("validOkFull"):t("validErrFull",{ n:res.errors.length });
list.textContent="";list.hidden=res.valid;
if (!res.valid) res.errors.slice(0,8).forEach((e)=>el("li","",`[${e.code}] ${e.path}: ${e.message}`,list));
const bytes=isKb?new TextEncoder().encode(JSON.stringify(S.kb)).length:((res.totalImageBytes||0)+6144);
$("export-size-badge").textContent=bytes>1024?Math.round(bytes/1024)+" KB":bytes+" B";
$("btn-export-zip").disabled=isKb||!res.valid;
$("btn-export-json").disabled=isKb||!res.valid;
$("btn-export-kb").disabled=!isKb||!res.valid;
return res;
}
function getGalDogPack(sp) {
if (S.galDogs[sp.id]) return S.galDogs[sp.id];
const pk=cloneFromBuiltin(sp.base);
pk.id=sp.id;pk.name=sp.name;pk.nameEn=sp.nameEn;pk.badgeColor=sp.badge;
if (sp.pal.irisColor) { pk.irisColor=sp.pal.irisColor;if (pk.components) pk.components.irisColor=sp.pal.irisColor;}
Object.assign(pk.palette,sp.pal);
S.galDogs[sp.id]=Promise.all(["core","tail","earLeft","earRight"].map((k)=>recolorUri(pk.parts[k],sp.recolor))).then((u)=>{
pk.parts={ core:u[0],tail:u[1],earLeft:u[2],earRight:u[3] };
return loadImg(u[0]).then((im)=>{
const c=document.createElement("canvas");c.width=im.naturalWidth||im.width;c.height=im.naturalHeight||im.height;
const ctx=c.getContext("2d");ctx.drawImage(im,0,0);
const m=pk.mouth;
const l0=sampleCanvas(ctx,c.width,c.height,m.lx,m.ly-5,3),l1=sampleCanvas(ctx,c.width,c.height,m.mx,m.my-6,3),l2=sampleCanvas(ctx,c.width,c.height,m.rx,m.ry-5,3);
if (l0&&l1&&l2) pk.mouth.lipCoverColors=[l0,l1,l2];
return pk;
});
});
return S.galDogs[sp.id];
}
function miniKbSvg(kb) {
const svg=svgEl("svg",{ viewBox:"0 0 260 120",width:240,height:110 }),bd=kb.case.border||"#261C14";
svgEl("rect",{ x:10,y:20,width:176,height:84,rx:10,fill:firstCol(kb.case.wallFront),stroke:bd,"stroke-width":2.2 },svg);
svgEl("rect",{ x:10,y:14,width:176,height:82,rx:10,fill:firstCol(kb.case.top),stroke:bd,"stroke-width":2.2 },svg);
svgEl("rect",{ x:18,y:22,width:160,height:66,rx:6,fill:firstCol(kb.plate.fill) },svg);
if (kb.rgb.defaultMode!=="off") svgEl("rect",{ x:20,y:24,width:156,height:62,rx:5,fill:"none",stroke:kb.rgb.glowColor,"stroke-width":2.2,opacity:0.78 },svg);
[["acc","a","a","a","a","a","a","a","mod"],["mod","a","a","a","a","a","a","a","mod"],["mod","a","a","a","a","a","a","acc"],["mod","mod","sp","mod","mod"]].forEach((row,ri)=>{
let x=23,y=27+ri*15;
row.forEach((k)=>{
const w=k==="sp"?66:(k==="acc"&&ri===2?26:k==="mod"?19:14);
const pal=k==="acc"?kb.keycaps.accent:k==="mod"?kb.keycaps.mod:k==="sp"?(kb.keycaps.space||kb.keycaps.alpha):kb.keycaps.alpha;
svgEl("rect",{ x,y:y+2,width:w,height:11,rx:2.5,fill:pal.frontWall,stroke:bd,"stroke-width":0.8 },svg);
svgEl("rect",{ x,y,width:w,height:10,rx:2.5,fill:pal.top,stroke:bd,"stroke-width":0.8 },svg);
x += w+2.5;
});
});
svgEl("rect",{ x:202,y:34,width:44,height:66,rx:22,fill:firstCol(kb.mouse.skirt),stroke:bd,"stroke-width":2.2 },svg);
svgEl("rect",{ x:202,y:28,width:44,height:64,rx:22,fill:firstCol(kb.mouse.top),stroke:bd,"stroke-width":2.2 },svg);
svgEl("line",{ x1:224,y1:29,x2:224,y2:54,stroke:bd,"stroke-width":1.3,opacity:0.55 },svg);
svgEl("rect",{ x:221,y:38,width:6,height:13,rx:3,fill:firstCol(kb.mouse.wheel),stroke:bd,"stroke-width":1.2 },svg);
return svg;
}
function renderGallery() {
const dh=$("gallery-dogs"),kh=$("gallery-kbs");
dh.textContent="";kh.textContent="";
const addCard=(host,bg,previewNode,name,id,desc,tags,onLoad,onDl,dlSuffix)=>{
const card=el("article","ws-gal-card",null,host);
const pv=el("div","ws-gal-preview",null,card);pv.style.background=bg;pv.appendChild(previewNode);
const body=el("div","ws-gal-body",null,card);
const top=el("div","ws-gal-top",null,body);el("span","ws-gal-name",name,top);el("span","ws-gal-id",id,top);
el("p","ws-gal-desc",desc,body);
const tg=el("div","ws-gal-tags",null,body);tags.forEach((s)=>el("span","ws-gal-tag",s,tg));
const ac=el("div","ws-gal-actions",null,body);
const b1=el("button","ws-btn ws-btn-soft",t("btnLoadStudio"),ac);b1.type="button";b1.onclick=onLoad;
const b2=el("button","ws-btn ws-btn-primary",t("btnDownload")+" "+dlSuffix,ac);b2.type="button";b2.onclick=onDl;
};
GALLERY_DOGS.forEach((sp)=>{
const img=el("img");img.alt=sp.nameEn;
getGalDogPack(sp).then((pk)=>Promise.all([loadImg(pk.parts.tail),loadImg(pk.parts.core),pk.parts.earLeft?loadImg(pk.parts.earLeft):null,pk.parts.earRight?loadImg(pk.parts.earRight):null]).then((ims)=>{
const c=document.createElement("canvas");c.width=416;c.height=416;
const ctx=c.getContext("2d");
const dp=(im,pl)=>{ if (!im||!pl) return;ctx.save();if (pl.rotDeg) { ctx.translate(pl.cx,pl.cy);ctx.rotate(pl.rotDeg*Math.PI/180);ctx.translate(-pl.cx,-pl.cy);} ctx.drawImage(im,pl.x,pl.y,pl.w,pl.h);ctx.restore();};
dp(ims[0],pk.placements.tail);ctx.drawImage(ims[1],0,0,416,416);dp(ims[2],pk.placements.earLeft);dp(ims[3],pk.placements.earRight);
const a=pk.anchors,m=pk.mouth,ng=a.noseGeom||DEFAULT_NOSE.golden;
[a.leftEye,a.rightEye].forEach((e,ei)=>{
if (pk.eyeStyle==="almond") {
const ang=(e.tiltDeg!==undefined?e.tiltDeg:(ei===0?-5:-4))*Math.PI/180,rx=e.rx*1.06,ry=e.ry*1.02;
ctx.save();ctx.translate(e.cx,e.cy);ctx.rotate(ang);
ctx.beginPath();ctx.moveTo(-rx,0.1);ctx.bezierCurveTo(-rx*0.58,-ry*1.22,rx*0.52,-ry*1.18,rx,0.2);ctx.bezierCurveTo(rx*0.50,ry*1.14,-rx*0.50,ry*1.12,-rx,0.1);ctx.closePath();
ctx.fillStyle="#1A120E";ctx.fill();ctx.save();ctx.clip();
ctx.fillStyle=pk.irisColor||"#6E3714";ctx.beginPath();ctx.ellipse(0,0,rx*0.96,ry*1.06,0,0,Math.PI*2);ctx.fill();
ctx.fillStyle="#0E0A08";ctx.beginPath();ctx.ellipse(0,0,rx*0.58,ry*0.62,0,0,Math.PI*2);ctx.fill();
ctx.fillStyle="#FFF";ctx.beginPath();ctx.arc(-rx*0.33,-ry*0.35,Math.max(1.9,ry*0.40),0,Math.PI*2);ctx.fill();
ctx.restore();ctx.strokeStyle="#1A120E";ctx.lineWidth=2.0;ctx.stroke();ctx.restore();
} else {
ctx.fillStyle=pk.palette.eyeFill;ctx.beginPath();ctx.ellipse(e.cx,e.cy,e.rx*1.15,e.ry*1.15,0,0,Math.PI*2);ctx.fill();
ctx.fillStyle="#FFF";ctx.beginPath();ctx.arc(e.cx-e.rx*0.3,e.cy-e.ry*0.25,2.3,0,Math.PI*2);ctx.fill();
}
});
ctx.fillStyle=pk.palette.nose;ctx.beginPath();ctx.ellipse(ng.cx,ng.cy,ng.rx,ng.ry,0,0,Math.PI*2);ctx.fill();
ctx.strokeStyle=pk.palette.ink;ctx.lineWidth=3.2;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(m.lx,m.ly);ctx.quadraticCurveTo(m.mx,m.my,m.rx,m.ry);ctx.stroke();
img.src=c.toDataURL("image/png");
}));
addCard(dh,sp.bg,img,S.lang==="en"?sp.nameEn:sp.name,sp.id,S.lang==="en"?sp.descEn:sp.descZh,["Size "+(sp.base==="shepherd"?"L":"M"),sp.base==="shepherd"?"Almond Amber":"4 PNG Parts",".potepup ZIP"],
()=>getGalDogPack(sp).then((pk)=>{ loadSkin(clone(pk));setView("dog");toast(t("toastLoaded",{ name:S.lang==="en"?pk.nameEn:pk.name }));}),
()=>getGalDogPack(sp).then((pk)=>downloadBlob(new Blob([buildPotepupZipBytes(pk)],{ type:"application/zip" }),pk.id+".potepup")),
".potepup");
});
GALLERY_KBS.forEach((kb)=>{
addCard(kh,"linear-gradient(135deg,#f8f5f0 0%,#ede6db 100%)",miniKbSvg(kb),S.lang==="en"?kb.nameEn:kb.name,kb.id,S.lang==="en"?kb.descriptionEn:kb.description,
["RGB: "+kb.rgb.defaultMode,"61-Key + Mouse",".potepup-kb"],
()=>{ S.kb=clone(kb);renderKbStudio();syncKbLive();setView("kb");toast(t("toastLoaded",{ name:S.lang==="en"?kb.nameEn:kb.name }));},
()=>downloadBlob(new Blob([JSON.stringify(kb,null,2)],{ type:"application/json" }),kb.id+".potepup-kb"),
".potepup-kb");
});
}
function loadSkin(pk) {
if (!pk.headphoneSpec) pk.headphoneSpec={ uCenter:-4.5,vCup:-15,halfSpan:73,archV:52.5 };
if (!pk.anchors.noseGeom) pk.anchors.noseGeom={ cx:pk.anchors.muzzleAnchor.x,cy:pk.anchors.muzzleAnchor.y,rx:11,ry:8.8 };
if (!pk.proportions.bodyOffset) pk.proportions.bodyOffset={ x:0,y:0 };
const hadBaked=Boolean(pk.diyZones&&pk.diyZones.furZonesBaked);
pk.diyZones=normalizeDiyZones(pk.diyZones);
pk.diyZones.furZonesBaked=hadBaked;
S.skin=pk;
S.activePreset=null;
S.rawParts=clone(pk.parts);
S.rawPartImgs={};
S.tintedParts=clone(pk.parts);
S.basePalette=clone(pk.palette);
S.baseLipCover=pk.mouth&&Array.isArray(pk.mouth.lipCoverColors)?pk.mouth.lipCoverColors.slice():["#FEE9CE","#FEE8CB","#FEE9CC"];
S.importedBakedSig=hadBaked?["core","tail","earLeft","earRight"].map((k)=>furZoneSig(pk.diyZones,k,pk.anchors,pk.placements[k])).join(";"):null;
$("dog-id").value=pk.id||"";$("dog-name").value=pk.name||"";$("dog-name-en").value=pk.nameEn||"";
$("dog-size").value=pk.sizeClass||"M";$("dog-eye-style").value=pk.eyeStyle||"bean";$("dog-badge").value=toHex6(pk.badgeColor,"#E8B074");
const initIris=toHex6(pk.irisColor||(pk.components&&pk.components.irisColor)||(pk.palette&&pk.palette.irisColor),"#9E531D");
if ($("dog-iris-color")) $("dog-iris-color").value=initIris;
updateIdWarn("dog-id-warn",pk.id||"",global.PotePupSkinLoader.LIMITS.builtinBreeds);
renderDogPalette();renderDiyStudio();renderInspector();
if (!hadBaked&&hasActiveFurZones(pk.diyZones)) {
rebuildTintedParts();
} else {
reloadPartImgs(()=>{ syncSkinLive(true);runValidation();});
}
}
function setView(v) {
S.view=v;document.body.setAttribute("data-view",v);
$("panel-dog").hidden=v!=="dog";$("panel-kb").hidden=v!=="kb";$("panel-gallery").hidden=v!=="gallery";
$("dog-export-actions").hidden=v==="kb";$("kb-export-actions").hidden=v!=="kb";
$$("[data-view-btn]").forEach((b)=>{ const a=b.getAttribute("data-view-btn")===v;b.classList.toggle("active",a);b.setAttribute("aria-selected",String(a));});
if (v==="kb") { syncKbLive();if (S.ctrl&&S.ctrl.demoMode==="live") { S.ctrl.setDemoMode("typing");syncTestBtns();} }
if (v==="gallery") renderGallery();
runValidation();
}
function setLang(l) {
S.lang=l==="en"?"en":"zh";
document.body.setAttribute("data-lang",S.lang);document.documentElement.lang=S.lang==="en"?"en":"zh-CN";
$$("[data-lang-btn]").forEach((b)=>b.classList.toggle("active",b.getAttribute("data-lang-btn")===S.lang));
$$("[data-i18n]").forEach((n)=>{ n.textContent=t(n.getAttribute("data-i18n"));});
renderPartSlots();renderDiyStudio();if (S.view==="gallery") renderGallery();
updateIdWarn("dog-id-warn",S.skin.id||"",global.PotePupSkinLoader.LIMITS.builtinBreeds);
updateIdWarn("kb-id-warn",S.kb.id||"",global.PotePupSkinLoader.LIMITS.reservedKbThemes);
runValidation();
}
function syncTestBtns() {
const c=S.ctrl;if (!c) return;
$("btn-test-typing").classList.toggle("active",c.demoMode==="typing");
$("btn-test-mouse").classList.toggle("active",c.demoMode==="mouse");
$("btn-test-headset").classList.toggle("active",!!c.musicPlaying);
const md=c.mood?c.mood.moodDemo:"auto";
$("btn-test-pet").classList.toggle("active",md==="pet");
$("btn-test-nap").classList.toggle("active",md==="yawn"||md==="nap");
}
function importFiles(files) {
return global.PotePupSkinLoader.parseDroppedFiles(files).then((res)=>{
if (!res.ok) { toast("Import failed: "+((res.errors&&res.errors[0]&&res.errors[0].message)||"Invalid"));return res;}
if (res.kind==="skin") { loadSkin(res.pack);setView("dog");toast(t("toastImportedSkin",{ name:res.pack.name }));}
else if (res.kind==="kb") { S.kb=res.pack;renderKbStudio();syncKbLive();setView("kb");toast(t("toastImportedKb",{ name:res.pack.name }));}
return res;
});
}
function bindEvents() {
$$("[data-view-btn]").forEach((b)=>{ b.onclick=()=>setView(b.getAttribute("data-view-btn"));});
$$("[data-lang-btn]").forEach((b)=>{ b.onclick=()=>setLang(b.getAttribute("data-lang-btn"));});
const inpImp=$("input-import-pack"),dropOv=$("ws-drop-overlay");
$("btn-import-pack").onclick=()=>{ inpImp.value="";inpImp.click();};
inpImp.onchange=()=>{ if (inpImp.files&&inpImp.files.length) importFiles(inpImp.files);};
let depth=0;
document.addEventListener("dragenter",(e)=>{ if (e.dataTransfer&&Array.from(e.dataTransfer.types||[]).includes("Files")) { e.preventDefault();depth++;dropOv.hidden=false;} });
document.addEventListener("dragover",(e)=>e.preventDefault());
document.addEventListener("dragleave",()=>{ if (--depth <= 0) { depth=0;dropOv.hidden=true;} });
document.addEventListener("drop",(e)=>{ e.preventDefault();depth=0;dropOv.hidden=true;if (e.dataTransfer&&e.dataTransfer.files.length) importFiles(e.dataTransfer.files);});
$$("[data-clone-breed]").forEach((b)=>{
b.onclick=()=>{
$$("[data-clone-breed]").forEach((x)=>x.classList.toggle("active",x===b));
loadSkin(cloneFromBuiltin(b.getAttribute("data-clone-breed")));
};
});
$("dog-id").oninput=(e)=>{ S.skin.id=e.target.value.trim();updateIdWarn("dog-id-warn",S.skin.id,global.PotePupSkinLoader.LIMITS.builtinBreeds);runValidation();};
$("dog-name").oninput=(e)=>{ S.skin.name=e.target.value;runValidation();};
$("dog-name-en").oninput=(e)=>{ S.skin.nameEn=e.target.value;runValidation();};
$("dog-size").onchange=(e)=>{ S.skin.sizeClass=e.target.value;syncSkinLive(false);runValidation();};
$("dog-eye-style").onchange=(e)=>{
S.skin.eyeStyle=e.target.value;
if (S.skin.components) S.skin.components.eyeStyle=e.target.value;
if (e.target.value==="almond"&&!S.skin.irisColor) {
const ic=($("dog-iris-color")&&$("dog-iris-color").value.toUpperCase())||"#9E531D";
S.skin.irisColor=ic;if (S.skin.components) S.skin.components.irisColor=ic;if (S.skin.palette) S.skin.palette.irisColor=ic;
}
renderDiyStudio();syncSkinLive(false);runValidation();
};
if ($("dog-iris-color")) $("dog-iris-color").oninput=(e)=>{
const v=e.target.value.toUpperCase();
S.skin.irisColor=v;if (S.skin.components) S.skin.components.irisColor=v;if (S.skin.palette) S.skin.palette.irisColor=v;
renderDiyStudio();syncSkinLive(false);runValidation();
};
$("dog-badge").oninput=(e)=>{ S.skin.badgeColor=e.target.value.toUpperCase();runValidation();};
const inpPart=$("input-part-file");
inpPart.onchange=()=>{ if (S.uploadPart&&inpPart.files[0]) handlePartUpload(S.uploadPart,inpPart.files[0]);inpPart.value="";};
$("btn-reset-part-place").onclick=()=>{
const ref=cloneFromBuiltin("golden");
if (S.selPart==="core") { S.skin.proportions.bodyScale=1;S.skin.proportions.pawWidthScale=1;S.skin.proportions.bodyOffset={ x:0,y:0 };}
else if (ref.placements[S.selPart]) S.skin.placements[S.selPart]=clone(ref.placements[S.selPart]);
renderPartPlacement();drawCalCanvas();syncSkinLive(false);runValidation();
};
$("btn-auto-sample").onclick=()=>autoSampleFur(false);
$$("[data-pick-target]").forEach((b)=>{ b.onclick=()=>setPickMode(b.getAttribute("data-pick-target"));});
const board=$("cal-board"),svg=$("cal-svg");
const toCal=(e)=>{ const r=board.getBoundingClientRect();return { x:((e.clientX-r.left)/r.width)*DOG_SIZE, y: ((e.clientY-r.top)/r.height)*DOG_SIZE };};
board.onclick=(e)=>{
if (!S.pickTarget) return;
const pt=toCal(e),hex=sampleCanvas($("cal-canvas").getContext("2d"),DOG_SIZE,DOG_SIZE,pt.x,pt.y,2);
if (hex) {
if (S.pickTarget==="legPrimary") S.skin.palette.legPrimary=hex;
else if (S.pickTarget==="legShade") S.skin.palette.legShade=hex;
else if (S.pickTarget==="lip") S.skin.mouth.lipCoverColors=[hex,hex,hex];
renderDogPalette();syncSkinLive(false);runValidation();toast(S.pickTarget+" -> "+hex);
}
setPickMode(null);
};
svg.onpointerdown=(e)=>{
if (S.pickTarget) return;
const hid=e.target&&e.target.getAttribute&&e.target.getAttribute("data-handle");
if (!hid) return;
e.preventDefault();S.drag=hid;svg.setPointerCapture(e.pointerId);
};
svg.onpointermove=(e)=>{ if (S.drag) { const pt=toCal(e);applyDrag(S.drag,pt.x,pt.y);} };
svg.onpointerup=svg.onpointercancel=()=>{ S.drag=null;};
global.addEventListener("keydown",(e)=>{ if (e.key==="Escape") { const sm=$("sponsor-modal");if (sm&&!sm.hidden) { sm.hidden=true;return;} if (S.pickTarget) setPickMode(null);} });
const openSponsor=()=>{ const sm=$("sponsor-modal");if (sm) sm.hidden=false;};
const closeSponsor=()=>{ const sm=$("sponsor-modal");if (sm) sm.hidden=true;};
$$("[data-open-sponsor]").forEach((b)=>{ b.onclick=openSponsor;});
const spClose=$("btn-close-sponsor"),spModal=$("sponsor-modal");
if (spClose) spClose.onclick=closeSponsor;
if (spModal) spModal.onclick=(e)=>{ if (e.target===spModal) closeSponsor();};
$("btn-toggle-guides").onclick=(e)=>{ S.showGuides=!S.showGuides;e.currentTarget.classList.toggle("active",S.showGuides);renderCalSvg();};
$("btn-toggle-hp-guide").onclick=(e)=>{ S.showHpGuide=!S.showHpGuide;e.currentTarget.classList.toggle("active",S.showHpGuide);renderCalSvg();};
$$("[data-cbg]").forEach((b)=>{ b.onclick=()=>{ document.body.setAttribute("data-canvas-bg",b.getAttribute("data-cbg"));$$("[data-cbg]").forEach((x)=>x.classList.toggle("active",x===b));};});
$$("[data-sbg]").forEach((b)=>{ b.onclick=()=>{ document.body.setAttribute("data-stage-bg",b.getAttribute("data-sbg"));$$("[data-sbg]").forEach((x)=>x.classList.toggle("active",x===b));};});
$$("[data-insp-tab]").forEach((b)=>{ b.onclick=()=>{ S.inspTab=b.getAttribute("data-insp-tab");$$("[data-insp-tab]").forEach((x)=>x.classList.toggle("active",x===b));renderInspector();};});
$$("[data-diy-tab]").forEach((b)=>{ b.onclick=()=>{ S.diyTab=b.getAttribute("data-diy-tab");renderDiyStudio();};});
$$("[data-diy-preset]").forEach((b)=>{ b.onclick=()=>applyDiyPreset(b.getAttribute("data-diy-preset"));});
const mBtn=$("btn-diy-master");
if (mBtn) mBtn.onclick=()=>{ S.skin.diyZones.enabled=!S.skin.diyZones.enabled;S.importedBakedSig=null;syncAllDiy(true);};
$$("[data-kb-base]").forEach((b)=>{ b.onclick=()=>{ S.kb=convertKbPreset(b.getAttribute("data-kb-base"));renderKbStudio();syncKbLive();runValidation();};});
$("kb-id").oninput=(e)=>{ S.kb.id=e.target.value.trim();updateIdWarn("kb-id-warn",S.kb.id,global.PotePupSkinLoader.LIMITS.reservedKbThemes);runValidation();};
$("kb-name").oninput=(e)=>{ S.kb.name=e.target.value;runValidation();};
$("kb-name-en").oninput=(e)=>{ S.kb.nameEn=e.target.value;runValidation();};
$$("[data-kb-rgb]").forEach((b)=>{ b.onclick=()=>{ S.kb.rgb.defaultMode=b.getAttribute("data-kb-rgb");$$("[data-kb-rgb]").forEach((x)=>x.classList.toggle("active",x===b));syncKbLive();runValidation();};});
$("kb-rgb-color").oninput=(e)=>{ const v=e.target.value.toUpperCase();$("kb-rgb-hex").value=v;S.kb.rgb.glowColor=v;syncKbLive();runValidation();};
$("kb-rgb-hex").onchange=(e)=>{ const v=e.target.value.trim().toUpperCase();if (/^#[0-9A-F]{6}$/.test(v)) { $("kb-rgb-color").value=v;S.kb.rgb.glowColor=v;syncKbLive();runValidation();} };
$("kb-rgb-bright").oninput=(e)=>{ S.kb.rgb.brightness=parseFloat(e.target.value);$("lbl-rgb-bright").textContent=S.kb.rgb.brightness.toFixed(2);runValidation();};
$("kb-rgb-speed").oninput=(e)=>{ S.kb.rgb.speed=parseFloat(e.target.value);$("lbl-rgb-speed").textContent=S.kb.rgb.speed.toFixed(1);runValidation();};
$("btn-test-typing").onclick=()=>{ S.ctrl.setDemoMode(S.ctrl.demoMode==="typing"?"live":"typing");syncTestBtns();};
$("btn-test-mouse").onclick=()=>{ S.ctrl.setDemoMode(S.ctrl.demoMode==="mouse"?"live":"mouse");syncTestBtns();};
$("btn-test-headset").onclick=()=>{ S.ctrl.setMusicPlaying(!S.ctrl.musicPlaying);syncTestBtns();};
$("btn-test-pet").onclick=()=>{ S.ctrl.setMoodDemo(S.ctrl.mood&&S.ctrl.mood.moodDemo==="pet"?"auto":"pet");syncTestBtns();};
$("btn-test-nap").onclick=()=>{ const c=S.ctrl.mood?S.ctrl.mood.moodDemo:"auto";S.ctrl.setMoodDemo(c==="yawn"?"nap":c==="nap"?"auto":"yawn");syncTestBtns();};
$("btn-export-zip").onclick=()=>{ const r=runValidation();if (r&&r.valid) downloadBlob(new Blob([buildPotepupZipBytes(S.skin)],{ type:"application/zip" }),S.skin.id+".potepup");};
$("btn-export-json").onclick=()=>{ const r=runValidation();if (r&&r.valid) downloadBlob(new Blob([JSON.stringify(prepareExportSkinPack(r.normalized||S.skin),null,2)],{ type:"application/json" }),S.skin.id+".potepup.json");};
$("btn-export-kb").onclick=()=>{ const r=runValidation();if (r&&r.valid) downloadBlob(new Blob([JSON.stringify(S.kb,null,2)],{ type:"application/json" }),S.kb.id+".potepup-kb");};
$("pill-valid-status").onclick=()=>$("card-export").scrollIntoView({ behavior:"smooth",block:"nearest" });
}
function bootstrap() {
const ns=global.PotePup;
if (!ns||!ns.PetSvgEngine||!ns.PetPeripherals||!ns.PetController||!global.PotePupSkinLoader) return;
S.engine=new ns.PetSvgEngine($("pet-dog-svg"),"golden");
S.peripherals=new ns.PetPeripherals($("pet-peripherals"),$("pet-bubbles"));
S.ctrl=new ns.PetController({ engine:S.engine,peripherals:S.peripherals,scaleBox:$("ws-stage-box"),isNative:false });
S.ctrl.start();
S.kb=clone(GALLERY_KBS[1]);
renderKbStudio();
loadSkin(cloneFromBuiltin("golden"));
const first=document.querySelector('[data-clone-breed="golden"]');
if (first) first.classList.add("active");
bindEvents();
setInterval(()=>{ const b=$("stage-fps-badge");if (b&&S.ctrl) b.textContent=Math.round(S.ctrl.fps||60)+" fps";},450);
global.PotePupWorkshop={
getSkinPack:()=>prepareExportSkinPack(S.skin),
getDiyZones:()=>clone(S.skin&&S.skin.diyZones),
getRawParts:()=>clone(S.rawParts),
setDiyZones:(dz)=>{ if (!S.skin) return Promise.resolve(false);S.importedBakedSig=null;S.skin.diyZones=normalizeDiyZones(dz);return syncAllDiy(true).then(()=>true);},
applyDiyPreset,
refreshDiy:()=>{ TINT_CACHE.clear();return syncAllDiy(true);},
getKbPack:()=>clone(S.kb),
exportSkinZipBytes:()=>Array.from(buildPotepupZipBytes(S.skin)),
exportSkinJsonString:()=>JSON.stringify(prepareExportSkinPack(S.skin),null,2),
exportKbJsonString:()=>JSON.stringify(S.kb,null,2),
validateCurrent:runValidation,setView,setLang,
loadGalleryDog:(id)=>{
const sp=GALLERY_DOGS.find((s)=>s.id===id);
return sp?getGalDogPack(sp).then((pk)=>{ loadSkin(clone(pk));return true;}):Promise.resolve(false);
},
loadGalleryKb:(id)=>{
const kb=GALLERY_KBS.find((k)=>k.id===id);
if (!kb) return false;
S.kb=clone(kb);renderKbStudio();syncKbLive();runValidation();return true;
},
getController:()=>S.ctrl,getEngine:()=>S.engine
};
}
if (document.readyState==="loading") document.addEventListener("DOMContentLoaded",bootstrap);
else bootstrap();
})(window);
