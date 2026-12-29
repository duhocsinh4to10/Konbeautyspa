#!/bin/bash
# Cài hoặc cập nhật web Kon Beauty trên máy chủ Ubuntu 24.04 trở lên. Chạy bằng quyền root.
# File "Dua len mang.bat" ở máy spa tự chép và chạy file này, bình thường không cần chạy tay.
#   cai-dat.sh --dia-chi <IP hoặc tên miền> --khoa <sha256> [--du-lieu file.db] [--khoa-ssh]
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive LC_ALL=C.UTF-8
SITE='' KEY='' DATA='' LOCK=''
while [ $# -gt 0 ]; do
  case "$1" in
    --dia-chi) SITE=$2; shift 2 ;;
    --khoa) KEY=$2; shift 2 ;;
    --du-lieu) DATA=$2; shift 2 ;;
    --khoa-ssh) LOCK=1; shift ;;
    *) echo "Không hiểu: $1"; exit 2 ;;
  esac
done
say() { echo "  - $*"; }
die() { echo "LỖI: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "Cần quyền root."
IP=''
if [[ $SITE =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then IP=$SITE
elif [[ ! $SITE =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z0-9-]{2,}$ ]]; then die "Địa chỉ không đúng: $SITE"; fi
[[ $KEY =~ ^[a-f0-9]{64}$ ]] || die "Khóa sao lưu không đúng."
. /etc/os-release
[ "$ID" = ubuntu ] && [ "${VERSION_ID%%.*}" -ge 24 ] || die "Máy chủ cần Ubuntu 24.04 trở lên, đang là ${PRETTY_NAME:-?}."
case "$(uname -m)" in x86_64) ARCH=x64 CARCH=amd64 CSUM=422771007d505ea97efd1177a4905b2c1a471cd426668f2ace3bcda3d8e30b11f9b1610bfb02c6ad60f2a795f56124f2f5eec6409c17d5a0dd4c21a11375fb94 ;; aarch64) ARCH=arm64 CARCH=arm64 CSUM=bd228ea44b6b95720a0c2d7b62886e99cb4a0b05356fe6e058c4a155618c913377b18e686839ae7fcc6c2c05aea2d549fa91f25aa3ef8d43cdead117259577ed ;; *) die "Loại máy chủ chưa hỗ trợ: $(uname -m)" ;; esac

SRC=$(cd "$(dirname "$0")/.." && pwd)
APP=/opt/kon-beauty LIB=/var/lib/kon-beauty ENVF=/etc/kon-beauty.env CADDY=/etc/caddy/Caddyfile
[ -f "$SRC/backend/src/server.js" ] || die "Thiếu mã nguồn phần mềm."
MARK='# Kon Beauty: file này do cai-dat.sh tạo'
if [ -s "$CADDY" ] && ! grep -qF "$MARK" "$CADDY"; then
  die "Máy chủ này đang có web khác dùng Caddy. Hãy dùng một máy chủ mới."
fi
if [ ! -d "$APP" ]; then
  USED=$(ss -ltnpH '( sport = :80 or sport = :443 )' | grep -v caddy || true)
  [ -z "$USED" ] || die "Máy chủ này đang chạy web khác (cổng 80 hoặc 443). Hãy dùng một máy chủ mới."
fi

say "Cài các gói cần thiết"
apt-get update -qq
apt-get install -y -qq ufw curl xz-utils ca-certificates unattended-upgrades iproute2 >/dev/null
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > /etc/apt/apt.conf.d/20auto-upgrades

say "Cài Node.js 24"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
URL=https://nodejs.org/dist/latest-v24.x
curl -fsSL --retry 3 "$URL/SHASUMS256.txt" -o "$TMP/sums"
FILE=$(grep -o "node-v24[0-9.]*-linux-$ARCH.tar.xz" "$TMP/sums" | head -1)
[ -n "$FILE" ] || die "Không tìm thấy bản Node.js phù hợp."
NODE=/opt/${FILE%.tar.xz}
if [ ! -x "$NODE/bin/node" ]; then
  curl -fsSL --retry 3 "$URL/$FILE" -o "$TMP/$FILE"
  (cd "$TMP" && grep " $FILE\$" sums | sha256sum -c --quiet -) || die "File Node.js tải về bị hỏng."
  tar -xJf "$TMP/$FILE" -C "$TMP" --no-same-owner
  rm -rf "$NODE" && mv "$TMP/${FILE%.tar.xz}" "$NODE"
fi

# Chứng chỉ cho địa chỉ IP cần Caddy mới hơn bản có sẵn trong Ubuntu.
CV=2.11.6
say "Cài Caddy $CV (HTTPS)"
if [ "$(/usr/local/bin/caddy version 2>/dev/null | cut -d' ' -f1)" != "v$CV" ]; then
  curl -fsSL --retry 3 "https://github.com/caddyserver/caddy/releases/download/v$CV/caddy_${CV}_linux_$CARCH.tar.gz" -o "$TMP/caddy.tgz"
  echo "$CSUM  $TMP/caddy.tgz" | sha512sum -c --quiet - || die "File Caddy tải về bị hỏng."
  mkdir "$TMP/caddy" && tar -xzf "$TMP/caddy.tgz" -C "$TMP/caddy" --no-same-owner caddy
  install -m 755 "$TMP/caddy/caddy" /usr/local/bin/caddy
  NEWCADDY=1
fi
id caddy >/dev/null 2>&1 || useradd --system --home-dir /var/lib/caddy --shell /usr/sbin/nologin caddy
install -d -m 700 -o caddy -g caddy /var/lib/caddy
install -d -m 755 /etc/caddy
cat > /etc/systemd/system/caddy.service <<'UNIT'
[Unit]
Description=Caddy (HTTPS cho Kon Beauty)
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0
[Service]
Type=notify
User=caddy
Environment=HOME=/var/lib/caddy
ExecStart=/usr/local/bin/caddy run --config /etc/caddy/Caddyfile
ExecReload=/usr/local/bin/caddy reload --config /etc/caddy/Caddyfile --force
Restart=always
RestartSec=5
TimeoutStopSec=5s
LimitNOFILE=1048576
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=full
ProtectHome=yes
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
[Install]
WantedBy=multi-user.target
UNIT

say "Chép phần mềm"
id kon >/dev/null 2>&1 || useradd --system --home-dir "$LIB" --shell /usr/sbin/nologin kon
install -d -m 755 "$APP"
install -d -m 700 -o kon -g kon "$LIB"
OLD=$(readlink "$APP/hien-tai" || true)
NEW=$APP/ban-$(date +%Y%m%d-%H%M%S)
install -d -m 755 "$NEW"
cp -r "$SRC/backend" "$SRC/frontend" "$NEW/"
chown -R root:root "$NEW"; chmod -R u=rwX,go=rX "$NEW"
printf 'SITE_HOST=%s\nBACKUP_KEY_SHA256=%s\nDATA_DIR=%s\nHOST=127.0.0.1\nPORT=3210\nTZ=Asia/Ho_Chi_Minh\n' "$SITE" "$KEY" "$LIB" > "$TMP/env"
[ ! -f "$ENVF" ] || cp -p "$ENVF" "$TMP/env.cu"
install -m 600 "$TMP/env" "$ENVF"
cat > /etc/systemd/system/kon-beauty.service <<UNIT
[Unit]
Description=Kon Beauty
After=network.target
StartLimitIntervalSec=0
[Service]
User=kon
EnvironmentFile=$ENVF
ExecStart=$NODE/bin/node --disable-warning=ExperimentalWarning $APP/hien-tai/backend/src/server.js
Restart=always
RestartSec=3
UMask=0077
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK
CapabilityBoundingSet=
ReadWritePaths=$LIB
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable -q kon-beauty

systemctl stop kon-beauty || true
KEPT=''
if [ -n "$DATA" ]; then
  if [ -f "$LIB/kon-beauty.db" ]; then
    KEPT=$LIB/cat-lai-$(date +%Y%m%d-%H%M%S)
    install -d -m 700 -o kon -g kon "$KEPT"
    for f in "$LIB"/kon-beauty.db*; do mv "$f" "$KEPT/"; done
    say "Dữ liệu cũ trên máy chủ được cất ở $KEPT"
  fi
  install -m 600 -o kon -g kon "$DATA" "$LIB/kon-beauty.db"
  say "Đã đưa dữ liệu vào"
fi
[ -f "$LIB/kon-beauty.db" ] || die "Máy chủ chưa có dữ liệu. Chạy lại và chọn chuyển dữ liệu."

ln -sfn "$NEW" "$APP/hien-tai"
ready() {
  for _ in $(seq 1 20); do
    curl -fs -m 3 -H "Host: $SITE" http://127.0.0.1:3210/api/me 2>/dev/null | grep -q '"online":true' && return 0
    sleep 1
  done
  return 1
}
systemctl start kon-beauty || true
if ! ready; then
  journalctl -u kon-beauty -n 15 --no-pager >&2 || true
  systemctl stop kon-beauty || true
  if [ -n "$KEPT" ]; then
    rm -f "$LIB"/kon-beauty.db*
    mv "$KEPT"/* "$LIB/" && rmdir "$KEPT"
  fi
  if [ -n "$OLD" ] && [ -d "$OLD" ]; then
    ln -sfn "$OLD" "$APP/hien-tai"
    [ ! -f "$TMP/env.cu" ] || install -m 600 "$TMP/env.cu" "$ENVF"
    systemctl start kon-beauty || true
    die "Bản mới không chạy được, đã quay về bản trước."
  fi
  die "Phần mềm chưa chạy được."
fi
say "Phần mềm đang chạy"

# Let's Encrypt cấp chứng chỉ cho địa chỉ IP với hạn 6 ngày; Caddy tự gia hạn, nên cổng 80 và 443 phải luôn mở.
# Trình duyệt mở bằng IP không gửi tên máy chủ, nên cần default_sni để chọn đúng chứng chỉ.
# KON_ACME, KON_ACME_CA chỉ dùng khi chạy thử với máy cấp chứng chỉ giả.
GLOBAL='' TLS=''
if [ -n "$IP" ]; then
  GLOBAL="{
	default_sni $IP
}"
  TLS="tls {
		issuer acme ${KON_ACME:-} {
			profile shortlived
			${KON_ACME_CA:+trusted_roots $KON_ACME_CA}
		}
	}"
fi
cat > "$TMP/Caddyfile" <<CADDYFILE
$MARK
$GLOBAL
$SITE {
	$TLS
	encode zstd gzip
	request_body {
		max_size 3MB
	}
	reverse_proxy 127.0.0.1:3210
}
CADDYFILE
HOME=$TMP /usr/local/bin/caddy validate --adapter caddyfile --config "$TMP/Caddyfile" >"$TMP/caddy.log" 2>&1 || { tail -3 "$TMP/caddy.log" >&2; die "Cấu hình HTTPS không hợp lệ."; }
install -m 644 "$TMP/Caddyfile" "$CADDY"
systemctl daemon-reload
systemctl enable -q caddy
if [ -n "${NEWCADDY:-}" ]; then systemctl restart caddy; else systemctl reload-or-restart caddy; fi
say "Đã bật HTTPS cho $SITE"

SSHPORT=$(sshd -T 2>/dev/null | awk '$1=="port"{print $2}' || true)
for p in ${SSHPORT:-22} 80 443; do ufw allow "$p/tcp" >/dev/null; done
ufw --force enable >/dev/null
say "Đã bật tường lửa"

if [ -n "$LOCK" ] && [ -s /root/.ssh/authorized_keys ]; then
  F=/etc/ssh/sshd_config.d/00-kon-beauty.conf
  printf '# Chỉ vào máy chủ bằng khóa trên máy ở spa, không dùng mật khẩu.\nPasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' > "$F"
  if sshd -t 2>/dev/null; then systemctl reload ssh 2>/dev/null || true; say "Đã tắt đăng nhập máy chủ bằng mật khẩu"; else rm -f "$F"; fi
fi

# Giữ 3 bản phần mềm gần nhất.
ls -1d "$APP"/ban-* | sort | head -n -3 | while read -r d; do [ "$d" = "$NEW" ] || [ "$d" = "$OLD" ] || rm -rf "$d"; done
echo "XONG"
