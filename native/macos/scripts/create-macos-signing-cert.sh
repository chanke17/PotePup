#!/usr/bin/env bash
# 一次性创建 PotePup 的「固定签名证书」（自签名，免费，20 年有效期，不需要苹果开发者账号）。
#
# 为什么需要：macOS TCC 按「代码签名的 Designated Requirement」记住输入监控权限。
# 如果使用临时（ad-hoc）签名，每次重新编译 CDHash 都会变化，系统会把新版本当成全新 App，
# 导致用户每次更新都要重新开启「输入监控」，且系统设置里还会残留失效的旧条目。
# 使用同一张固定证书签名后，Designated Requirement 绑定到 Bundle ID + 证书指纹，
# 后续覆写更新后权限会稳定保留。
#
# 注意：本脚本只会把证书导入当前用户的「登录」钥匙串并授权给 /usr/bin/codesign，
# 不会修改系统全局信任设置，也不会触碰任何 TCC 数据库。
#
# 用法（在 Mac 上执行一次即可）：
#   bash native/macos/scripts/create-macos-signing-cert.sh [备份目录，默认 ~/PotePup-signing]
#
# 执行后：
#   - 证书导入「登录」钥匙串，本机 ./build.sh 会自动识别并使用「PotePup Code Signing」签名
#   - 备份目录里有 potepup-signing.p12 和密码：请妥善离线备份，切勿提交到公开仓库！
#   - 如果用 GitHub Actions 打包，把脚本最后打印的两项填进仓库 Secrets：
#       MACOS_SIGN_P12_BASE64 / MACOS_SIGN_P12_PASSWORD
set -euo pipefail

NAME="PotePup Code Signing"
OUT_DIR="${1:-$HOME/PotePup-signing}"
KEYCHAIN="$HOME/Library/Keychains/login.keychain-db"
OPENSSL=/usr/bin/openssl   # macOS 自带的 LibreSSL，导出的 .p12 能被 security 直接导入

if [ "$(uname -s)" != "Darwin" ]; then
    echo "请在 Mac 上运行这个脚本。" >&2
    exit 1
fi

if security find-identity -p codesigning 2>/dev/null | grep -q "\"$NAME\""; then
    echo "钥匙串里已经有「${NAME}」证书，不需要重新创建。"
    echo "注意：不要删除或重新生成它，否则用户更新后需要重新授权一次「输入监控」。"
    exit 0
fi

mkdir -p "$OUT_DIR"
chmod 700 "$OUT_DIR"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cat > "$WORK/cert.cnf" <<EOF
[ req ]
distinguished_name = dn
x509_extensions = ext
prompt = no
[ dn ]
CN = $NAME
[ ext ]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
extendedKeyUsage = critical, codeSigning
subjectKeyIdentifier = hash
EOF

"$OPENSSL" req -x509 -newkey rsa:2048 -nodes -days 7300 \
    -config "$WORK/cert.cnf" -keyout "$WORK/key.pem" -out "$WORK/cert.pem"

P12_PASSWORD="$("$OPENSSL" rand -hex 16)"
LEGACY=""
if "$OPENSSL" version | grep -q "^OpenSSL 3"; then LEGACY="-legacy"; fi
"$OPENSSL" pkcs12 -export $LEGACY -inkey "$WORK/key.pem" -in "$WORK/cert.pem" \
    -name "$NAME" -out "$OUT_DIR/potepup-signing.p12" -passout "pass:$P12_PASSWORD"

security import "$OUT_DIR/potepup-signing.p12" -k "$KEYCHAIN" -P "$P12_PASSWORD" -T /usr/bin/codesign

printf '%s\n' "$P12_PASSWORD" > "$OUT_DIR/p12-password.txt"
base64 < "$OUT_DIR/potepup-signing.p12" > "$OUT_DIR/potepup-signing.p12.base64.txt"
chmod 600 "$OUT_DIR"/*

echo ""
echo "✅ 已创建并导入「${NAME}」证书。现在运行 native/macos/build.sh 就会自动用它签名。"
echo "   第一次签名时如果弹出「codesign 想要使用钥匙串中的密钥」，请点「始终允许」。"
echo ""
echo "📦 备份文件（请妥善保存，不要上传到公开仓库）：$OUT_DIR"
echo ""
echo "🔧 如果用 GitHub Actions 打包 Mac 版，在仓库 Settings → Secrets and variables → Actions 新建："
echo "   MACOS_SIGN_P12_BASE64   = $OUT_DIR/potepup-signing.p12.base64.txt 的全部内容"
echo "   MACOS_SIGN_P12_PASSWORD = $OUT_DIR/p12-password.txt 的内容"
