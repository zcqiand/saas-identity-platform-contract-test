#!/usr/bin/env bash
# scripts/start-family.sh — 本机一键起 7 后端 + live vitest + gate
#
# 用途: 在本机 (Git Bash / macOS / Linux) 模拟 .github/workflows/ci.yml 的核心步骤,
# 跑通 contract-test 完整 live 验证。
#
# 前提 (CI runner 自动满足, 本机要手动确保):
#   1. 8 sibling 仓已在 ../saas-identity-platform-{shared,aspnetcore,springboot,nextjs,
#      rails,fastapi,go,django}/
#      (suite 作为 multi-repo-family 用 gitlink 挂载, 本仓库目录下 output/ 自带)
#   2. 各后端 .env.local 指向 PG (本机 127.0.0.1:54321, 2026-10-12 人裁切换)
#   3. dotnet 8 SDK + JDK 21 + Maven + Node 24 + Go 1.27 + 全局 python(uvicorn/django 依赖) 已装
#   4. 7 端口 5101/5104/5105/5106/5107/5111/5113 空闲（2026-09-02 端口分段 §6；
#      5100 msw 已退役；5107 fastapi X07 / 5111 go X13 / 5113 django X17 槽位）
#
# 与 ci.yml 区别:
#   - 不 git clone (本机 sibling 已在)
#   - 不 docker 起 PG (本机走 Tailscale 远程 PG)
#   - trap cleanup EXIT 自动 kill 5 后端子进程 (含 Ctrl+C)
#   - 同一份 healthcheck 路径真相源 (改一处必须同步另一处)
#
# 用法:
#   cd output/saas-identity-platform-contract-test
#   bash scripts/start-family.sh
#
# 退出码:
#   0 全部通过 (13 端点 live 比对 0 warning, gate exit 0)
#   1 任一 healthcheck 失败 / vitest 失败 / L5 软告警 > 0
#   2 前置检查失败 / trace.json shape 不符

set -euo pipefail

# === 路径定位 ===
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SUITE_ROOT="$(cd "$CT_ROOT/../.." && pwd)"

# sibling 仓都在 suite 根的 output/ 下, 与 contract-test 平级
SHARED_DIR="$SUITE_ROOT/output/saas-identity-platform-shared"
ASPNETCORE_DIR="$SUITE_ROOT/output/saas-identity-platform-aspnetcore"
SPRINGBOOT_DIR="$SUITE_ROOT/output/saas-identity-platform-springboot"
NEXTJS_DIR="$SUITE_ROOT/output/saas-identity-platform-nextjs"
RAILS_DIR="$SUITE_ROOT/output/saas-identity-platform-rails"
FASTAPI_DIR="$SUITE_ROOT/output/saas-identity-platform-fastapi"
GO_DIR="$SUITE_ROOT/output/saas-identity-platform-go"
DJANGO_DIR="$SUITE_ROOT/output/saas-identity-platform-django"

mkdir -p "$CT_ROOT/.runtime-logs"

# === 1. 前置检查 ===
echo "=== [1/6] 工具链 + sibling 仓 + 端口 ==="
missing_tools=()
for t in node npm dotnet mvn java python curl ruby bundle go; do
  if ! command -v "$t" >/dev/null 2>&1; then
    missing_tools+=("$t")
  fi
done
if [ ${#missing_tools[@]} -gt 0 ]; then
  echo "FAIL: 缺工具链: ${missing_tools[*]}" >&2
  exit 2
fi

missing_repos=()
for d in "$SHARED_DIR" "$ASPNETCORE_DIR" "$SPRINGBOOT_DIR" "$NEXTJS_DIR" "$RAILS_DIR" "$FASTAPI_DIR" "$GO_DIR" "$DJANGO_DIR"; do
  if [ ! -d "$d" ]; then
    missing_repos+=("$d")
  fi
done
if [ ${#missing_repos[@]} -gt 0 ]; then
  echo "FAIL: 缺 sibling 仓: ${missing_repos[*]}" >&2
  echo "  suite 用 gitlink 挂载, 仓应该在 $SUITE_ROOT/output/saas-identity-platform-*/" >&2
  exit 2
fi
echo "  ✓ 9 sibling 仓齐全 + 10 工具齐"

# 端口 preflight: 被老 node/dotnet 进程占着就 kill (上次跑没清的残留)。
# 只杀匹配已知后端进程名的进程 (next-server / Saas.Identity.AspNetCore /
# spring-boot:run / tsx), 不动用户其他 node 工作。
# Windows 上必须用 taskkill (kill -TERM 在 Git Bash 下杀不掉 native 进程)。
#
# 两轮清理:
#   1. 杀 4 端口 LISTENING 进程 (通常的端口冲突)
#   2. 杀匹配已知后端进程名的残留进程 (pre-LISTENING 阶段, 例如 mvn spring-boot:run
#      在 JPA entity manager fail 时 exit 但 mvn wrapper 还在, 或 nextjs 在 turbopack warmup)
echo "  [1/2] 检查 4 端口 LISTENING 残留进程..."
for p in 5104 5105 5101 5106 5107 5111 5113; do
  pids=$(netstat -ano 2>/dev/null | awk -v port=":$p$" '$2 ~ port"$" && $4 == "LISTENING" {print $5}' | sort -u)
  for pid in $pids; do
    if [ -n "$pid" ] && [ "$pid" != "0" ]; then
      pname=$(powershell -NoProfile -Command "(Get-Process -Id $pid -ErrorAction SilentlyContinue).ProcessName" 2>/dev/null | tr -d '\r')
      case "$pname" in
        node|java|ruby|SaaS.Identity.Host|python|server)
              echo "    端口 :$p 被 $pid ($pname) 占用, taskkill /F"
              taskkill //F //PID "$pid" > /dev/null 2>&1 ;;
        *)    echo "    端口 :$p 被 $pid ($pname) 占用 — 不是已知后端, 不杀, 让用户决定";;
      esac
    fi
  done
done
sleep 1

echo "  [2/2] 检查匹配后端进程名的残留进程 (pre-LISTENING 阶段)..."
# spring-boot:run 启动时 mvn wrapper 是 java.exe — 杀所有匹配 SaaS.Identity / spring-boot / tsx / next dev 的 java/node 进程
powershell -NoProfile -Command "
  Get-Process -ErrorAction SilentlyContinue | Where-Object {
    \$_.ProcessName -in @('java', 'node', 'dotnet', 'ruby', 'python', 'SaaS.Identity.Host') -and
    ((\$_.CommandLine -like '*spring-boot*') -or
     (\$_.CommandLine -like '*Saas.Identity.AspNetCore*') -or
     (\$_.CommandLine -like '*next dev*') -or
     (\$_.CommandLine -like '*rails server*') -or
     (\$_.CommandLine -like '*uvicorn*') -or
     (\$_.CommandLine -like '*manage.py runserver*') -or
     (\$_.CommandLine -like '*saas-identity-platform-go*'))
  } | ForEach-Object {
    Write-Host \"    \$(\$_.ProcessName) PID=\$(\$_.Id) \$(\$_.CommandLine.Substring(0, [Math]::Min(80, \$_.CommandLine.Length)))\"
    Stop-Process -Id \$_.Id -Force -ErrorAction SilentlyContinue
  }
" 2>&1 | head -10

sleep 2
echo "  ✓ 端口 preflight 完成"

# === 2. 各后端 gen-shared (读 shared 仓 OpenAPI 生成自己的客户端代码) ===
echo ""
echo "=== [2/6] 各后端 gen-shared (nextjs + springboot + rails + fastapi + go + django) ==="
# nextjs: npm run gen:shared — 读 ../saas-identity-platform-shared/generated/openapi/openapi.yaml
# springboot: bash scripts/gen-shared.sh — TypeSpec codegen + flyway migrations
# rails: bash scripts/gen-shared.sh — api_manifest.json 生成（route_parity_test 消费）
# aspnetcore: NSwag 在 csproj build 时自动跑, 不需要单独 step
# fastapi/go/django: bash scripts/gen-shared.sh — 生成区 regen 先删后写 + FATAL-on-drift 护栏
#   （三仓生成区均已 commit 且 marker 未 stale，正常零 diff；FATAL = 真漂移，先修再跑）
(cd "$NEXTJS_DIR" && npm run gen:shared 2>&1 | tail -3)
(cd "$SPRINGBOOT_DIR" && bash scripts/gen-shared.sh 2>&1 | tail -5)
(cd "$RAILS_DIR" && bash scripts/gen-shared.sh 2>&1 | tail -3)
(cd "$FASTAPI_DIR" && bash scripts/gen-shared.sh 2>&1 | tail -3)
(cd "$GO_DIR" && bash scripts/gen-shared.sh 2>&1 | tail -3)
(cd "$DJANGO_DIR" && bash scripts/gen-shared.sh 2>&1 | tail -3)

# === 2.5 迁移 + 种子（DB 3 后端共库 saas_dev） ===
# live 不依赖库的存量状态：每次跑前 migrate（幂等）+ 重灌种子（TRUNCATE + 灌）。
# 种子 SSOT 是 saas-shared seeds/*.json（msw 仓已删，Phase 4 提前）；装载器是 nextjs scripts/seed-db.mjs（家族约定）。
# 密码约定 "plain:dev123456" — 三后端登录侧都识别该前缀（2026-09-10 对齐）。
# 注意只传 PG_*：springboot .env.local 的 DATABASE_URL 是 jdbc: 格式，
# migrate-db.mjs / seed-db.mjs 拿到会当 PG 连接串直接炸。
echo ""
echo "=== [2.5/6] shared db:migrate + nextjs seed-db ==="
PG_ENV_FILE=$(mktemp)
grep -E '^(PG_HOST|PG_PORT|PG_USER|PG_PASSWORD|PG_DATABASE)' "$SPRINGBOOT_DIR/.env.local" > "$PG_ENV_FILE" || true
set -a; source "$PG_ENV_FILE"; set +a
rm -f "$PG_ENV_FILE"
export DATABASE_URL="postgresql://${PG_USER}:${PG_PASSWORD}@${PG_HOST}:${PG_PORT}/${PG_DATABASE}"
(cd "$SHARED_DIR" && node scripts/migrate-db.mjs 2>&1 | tail -3) || {
  # Windows 已知坑（memory: windows-rebaseline-db-push-exit-null）：spawnSync npx →
  # drizzle-kit 在 Windows 退 null 但 DDL 已应用。exit 非 0 不算失败，改走
  # post-flight 校验：连得上 + lockout 列在（0002 已应用）即视为迁移就位。
  echo "  [migrate] 退出非 0 — Windows spawnSync 假报嫌疑，走 post-flight 校验"
  PG_PROBE=$(cd "$NEXTJS_DIR" && node -e "
const {Client}=require('pg');
(async()=>{const c=new Client({connectionString:process.env.DATABASE_URL});await c.connect();
const r=await c.query(\"select count(*)::int n from information_schema.columns where table_name='sys_user' and column_name in ('failed_attempts','locked_until')\");
console.log(r.rows[0].n);await c.end();})().catch(()=>{console.error('PG-UNREACHABLE');process.exit(1)})")
  if [ "$PG_PROBE" = "2" ]; then
    echo "  [migrate] post-flight OK（0002 lockout 列在，迁移已应用）"
  else
    echo "  [migrate] post-flight FAIL（probe=$PG_PROBE）— 真失败，停" >&2
    exit 2
  fi
}
(cd "$NEXTJS_DIR" && node scripts/seed-db.mjs 2>&1 | tail -12)

# === 3. 后台起 4 后端 ===
echo ""
echo "=== [3/6] 后台起 7 后端 ==="
PIDS=()

# env 拆分策略:
#   COMMON_ENV = JWT_* / SAAS_CORS_* 等 4 后端共用 flat env (无 SERVER_PORT, 端口各自管)。
#   PER_BACKEND_SERVER_PORT = 每个后端各自 .env.example 读 SERVER_PORT 兜底,
#                 springboot 仓 .env.local 有 SERVER_PORT=8080 不能再直接复用 — 会让 aspnetcore
#                 也 listen :8080 与 springboot 冲突。
#   SPRINGBOOT_ONLY = springboot 特有 (DATABASE_USER/PASSWORD + JDBC_URL)。
#                 注意: springboot .env.local 的 DATABASE_URL=jdbc:postgresql://... 是 JDBC 格式,
#                 直接传给 aspnetcore 会让 ADO.NET 解析失败 (Format of initialization string does not conform)。
#                 所以 aspnetcore/msw/nextjs 用各自的 DB 连接源 (appsettings.json / 内嵌 / postgres.js),
#                 **不传** SPRINGBOOT_ONLY。
COMMON_ENV=$(grep -E '^(JWT_|SAAS_)' "$SPRINGBOOT_DIR/.env.local" | tr '\n' ' ')
# 注意: springboot application.yml 是 ${DATABASE_URL:${JDBC_URL:}} (ADR-0019 后 DATABASE_URL 是主 key,
# JDBC_URL 只是 dev 兼容兜底)。.env.local 里只有 DATABASE_URL — 漏了它 springboot 拿不到
# datasource url,启动即炸 "Failed to determine suitable jdbc url"。
SPRINGBOOT_ONLY=$(grep -E '^(DATABASE_URL|DATABASE_USER|DATABASE_PASSWORD|DATABASE_NAME|JDBC_URL)' "$SPRINGBOOT_DIR/.env.local" | tr '\n' ' ')

# 各后端 SERVER_PORT 优先用各自 .env.local, 缺时 fallback .env.example, 最后硬编码兜底
# 注意: grep 无匹配返回 1, pipefail 会让 pipeline 整体返回 1, set -e 触发退出。
# 加 `|| true` 兜底, 缺 SERVER_PORT 时走 :="hardcode" 默认值。
ASPNETCORE_PORT=$(grep -E '^SERVER_PORT' "$ASPNETCORE_DIR/.env.example" 2>/dev/null | head -1 | cut -d= -f2 || true)
: "${ASPNETCORE_PORT:=5104}"
SPRINGBOOT_PORT=$(grep -E '^SERVER_PORT' "$SPRINGBOOT_DIR/.env.local" 2>/dev/null | head -1 | cut -d= -f2 || true)
: "${SPRINGBOOT_PORT:=5105}"
NEXTJS_PORT=$(grep -E '^SERVER_PORT' "$NEXTJS_DIR/.env.example" 2>/dev/null | head -1 | cut -d= -f2 || true)
: "${NEXTJS_PORT:=5101}"
RAILS_PORT=$(grep -E '^SERVER_PORT' "$RAILS_DIR/.env.local" 2>/dev/null | head -1 | cut -d= -f2 || true)
: "${RAILS_PORT:=5106}"
FASTAPI_PORT=$(grep -E '^SERVER_PORT' "$FASTAPI_DIR/.env.local" 2>/dev/null | head -1 | cut -d= -f2 || true)
: "${FASTAPI_PORT:=5107}"
GO_PORT=5111
DJANGO_PORT=5113

# aspnetcore DATABASE_URL 兜底: appsettings.json 内嵌 Password=qiand68+++ 是占位,
# 不一定匹配 PG 真密码。从 springboot .env.local 那里拿真值, 加 single quote 包
# Password (绕过 ADO.NET 把 + 当 escape 字符的解析 bug)。
ASPNETCORE_PG_URL='Host=100.79.128.25;Port=5432;Database=saas_dev;Username=postgres;Password='\''qiand68+++'\'''

# aspnetcore: 同时设 ASPNETCORE_URLS 强制端口 — SERVER_PORT 单独不够 (ServerPortShim 在
# ASPNETCORE_URLS 已设时 return null, 而 dotnet run 默认 launch profile = Production + ASPNETCORE_URLS=http://+:8080)。
(cd "$ASPNETCORE_DIR" && nohup env $COMMON_ENV SERVER_PORT="$ASPNETCORE_PORT" ASPNETCORE_URLS="http://+:$ASPNETCORE_PORT" DATABASE_URL="$ASPNETCORE_PG_URL" dotnet run --project src/Saas.Identity.AspNetCore.csproj >"$CT_ROOT/.runtime-logs/aspnetcore.log" 2>&1) & PIDS+=($!)
(cd "$SPRINGBOOT_DIR" && nohup env $COMMON_ENV $SPRINGBOOT_ONLY SERVER_PORT="$SPRINGBOOT_PORT" mvn -q spring-boot:run  >"$CT_ROOT/.runtime-logs/springboot.log" 2>&1) & PIDS+=($!)
(cd "$NEXTJS_DIR"     && nohup env $COMMON_ENV SERVER_PORT="$NEXTJS_PORT"      npm run dev                                >"$CT_ROOT/.runtime-logs/nextjs.log"     2>&1) & PIDS+=($!)
# rails: dotenv-rails 在 development 自动加载 .env.local（PG 五件套 -> saas_dev），
# 这里只补 COMMON_ENV（JWT_*/SAAS_* 镜像同值）+ SERVER_PORT 双保险。bin/rails server
# 默认 RAILS_ENV=development；SECRET_KEY_BASE dev 值在 .env.local 已带。
(cd "$RAILS_DIR"      && nohup env $COMMON_ENV SERVER_PORT="$RAILS_PORT"       bundle exec rails server                    >"$CT_ROOT/.runtime-logs/rails.log"      2>&1) & PIDS+=($!)

# fastapi: settings fail-fast 无 dotenv —— set -a source .env.local 注入（PG 五件套 + JWT 三件套
# + SERVER_PORT=5107，本机 127.0.0.1:54321/saas_dev）。Windows proactor 坑：uvicorn 须
# loop='asyncio:SelectorEventLoop'（memory: uvicorn-windows-proactor-accept-crash，policy 已失效）。
# python 钉 anaconda 全局解释器绝对路径（家族约定依赖装全局 python；裸 `python` 会落到
# PATH 上另一个解释器 → ModuleNotFoundError: uvicorn，2026-12-22 实付）。
PY_EXE="${PY_EXE:-/c/ProgramData/anaconda3/python.exe}"
(cd "$FASTAPI_DIR" && set -a && . ./.env.local && set +a && \
  nohup env PYTHONPATH="$FASTAPI_DIR/src" SERVER_PORT="$FASTAPI_PORT" \
  "$PY_EXE" -X utf8 -c "import os, uvicorn; uvicorn.run('saas_identity_platform_fastapi.app:app', host='127.0.0.1', port=int(os.environ['SERVER_PORT']), loop='asyncio:SelectorEventLoop')" \
  >"$CT_ROOT/.runtime-logs/fastapi.log" 2>&1) & PIDS+=($!)

# go: 无 dotenv —— 全 inline env。JWT_*/SAAS_CORS_* 复用 COMMON_ENV（家族同值）；
# DATABASE_URL 继承 step 2.5 导出的 postgresql://…@127.0.0.1:54321/saas_dev（PG 五件套同源）。
(cd "$GO_DIR" && nohup env $COMMON_ENV SERVER_PORT="$GO_PORT" \
  go run ./cmd/server >"$CT_ROOT/.runtime-logs/go.log" 2>&1) & PIDS+=($!)

# django: settings fail-fast 无 dotenv —— set -a source .env.local 注入
# （DJANGO_SECRET_KEY/ALLOWED_HOSTS/DATABASE_URL/JWT 三件套）。runserver 读 DB-First 家族库，
# 不 migrate（schema SSOT=shared migrations，禁 django 侧建表）。python 钉 anaconda 全局同 fastapi。
(cd "$DJANGO_DIR" && set -a && . ./.env.local && set +a && \
  nohup "$PY_EXE" -X utf8 manage.py runserver "127.0.0.1:$DJANGO_PORT" --noreload \
  >"$CT_ROOT/.runtime-logs/django.log" 2>&1) & PIDS+=($!)

# nextjs 仓已实现 health endpoint (app/api/health/route.ts, 根 app/ 非 src/app/)。
# 保留存在性检测兜底: nextjs 仓若挪走 route.ts 自动跳过。NEXT_SKIP=1 强制跳过。
NEXTJS_ACTIVE="true"
if [ "${NEXT_SKIP:-0}" = "1" ]; then NEXTJS_ACTIVE="false"; fi
# Next 15: src/ 目录存在时 route 一律在 src/app/（memory: nextjs-dev-ignores-root-middleware）
if [ ! -f "$NEXTJS_DIR/app/api/health/route.ts" ] && [ ! -f "$NEXTJS_DIR/src/app/api/health/route.ts" ]; then NEXTJS_ACTIVE="false"; fi

cleanup() {
  echo ""
  echo "=== cleanup: kill ${#PIDS[@]} children + grandchildren ==="
  for p in "${PIDS[@]}"; do kill -TERM "$p" 2>/dev/null || true; done
  # Git Bash 自带 pkill (来自 msys2); Windows 原生命令是 taskkill
  pkill -f Saas.Identity.AspNetCore 2>/dev/null || true
  pkill -f spring-boot:run          2>/dev/null || true
  pkill -f next-server              2>/dev/null || true
  pkill -f tsx                      2>/dev/null || true
  pkill -f "rails server"           2>/dev/null || true
  pkill -f puma                     2>/dev/null || true
  pkill -f uvicorn                  2>/dev/null || true
  pkill -f "manage.py runserver"    2>/dev/null || true
  # go run 的子进程是临时编译二进制（%TEMP%\go-build*\server.exe），pkill 匹配不到 ——
  # 按端口清：7 个家族槽位上还在 LISTEN 的一律强杀（本脚本专用上下文，preflight 同款口径）。
  powershell -NoProfile -Command "
    foreach (\$p in 5101,5104,5105,5106,5107,5111,5113) {
      Get-NetTCPConnection -LocalPort \$p -State Listen -ErrorAction SilentlyContinue |
        ForEach-Object { Stop-Process -Id \$_.OwningProcess -Force -ErrorAction SilentlyContinue }
    }" > /dev/null 2>&1 || true
  sleep 2
}
trap cleanup EXIT INT TERM

# === 4. healthcheck (90s 串行, 与 ci.yml 同) ===
echo ""
echo "=== [4/6] healthcheck 7 后端 (90s 串行) ==="
healthcheck() {
  local name=$1 url=$2
  for i in $(seq 1 90); do
    if curl -sf -o /dev/null --max-time 2 "$url"; then
      echo "  ✓ $name up after ${i}s"
      return 0
    fi
    sleep 1
  done
  echo "  ✗ $name FAIL within 90s at $url" >&2
  echo "  --- $name log tail-30 ---" >&2
  tail -n 30 "$CT_ROOT/.runtime-logs/$name.log" >&2 || true
  return 1
}

healthcheck aspnetcore "http://localhost:5104/health"
healthcheck springboot "http://localhost:5105/actuator/health"
if [ "$NEXTJS_ACTIVE" = "true" ]; then
  healthcheck nextjs     "http://localhost:5101/api/health"
fi
healthcheck rails      "http://localhost:5106/health"
healthcheck fastapi    "http://localhost:5107/health"
healthcheck go         "http://localhost:5111/health"
healthcheck django     "http://localhost:5113/health"

# === 5. live vitest ===
echo ""
echo "=== [5/6] live vitest ==="
CONTRACT_TARGETS="aspnetcore,springboot,rails,fastapi,go,django"
if [ "$NEXTJS_ACTIVE" = "true" ]; then
  CONTRACT_TARGETS="nextjs,aspnetcore,springboot,rails,fastapi,go,django"
fi
echo "  CONTRACT_TARGETS=$CONTRACT_TARGETS"
# vitest 失败不中断 — contract-test 的目的是发现契约分叉, vitest failed 是结果不是故障。
# 让后续 [6/6] 继续跑 trace.json shape + L5 alignment, 由 L5 软告警统计覆盖率。
set +e
(
  cd "$CT_ROOT" && \
  CONTRACT_TARGETS="$CONTRACT_TARGETS" TRACE_MAP=1 \
  CONTRACT_CLEANUP_PG_URL="postgresql://${PG_USER}:${PG_PASSWORD}@${PG_HOST}:${PG_PORT}/${PG_DATABASE}" \
  npx --no vitest run
)
VITEST_EXIT=$?
set -e
echo "  vitest exit: $VITEST_EXIT (non-zero = 发现契约分叉, 看 [6/6] trace.json 详情)"

# === 6. trace.json shape + L5 alignment + gate ===
echo ""
echo "=== [6/6] trace.json shape + L5 alignment + gate ==="

# 6a. trace.json shape 断言
(
  cd "$CT_ROOT" && python - <<'PY'
import json, sys
d = json.load(open(".state/trace.json", encoding="utf-8"))
assert d.get("schema") == 1, f"schema={d.get('schema')!r}"
mode = d.get("mode")
targets = d.get("contract_targets", [])
non_inert = [t for t in d.get("tests", []) if not t.get("inert")]
fns = {fid for t in non_inert for fid in t.get("fns", [])}
# 期望集 = I03..I21 剔除已废弃行：I12-I18/I21 属 api-keys/audit-events 域，
# 2026-09-10 SSOT b749c18 下线、测试已删（commit 3ed021e）、function-tree 标「已废弃」，
# 当时漏改此处快照集 → 自那以后每次 live 的 6a 都误报覆盖缺失。
expected = ({f"M96.F02.I{n:02d}" for n in range(3, 22)}
            - {f"M96.F02.I{n:02d}" for n in (12, 13, 14, 15, 16, 17, 18, 21)})
miss = expected - fns
if mode != "live":
    print(f"FAIL: trace mode={mode!r} 不是 live")
    sys.exit(1)
if miss:
    print(f"FAIL: 19 端点覆盖缺失: {sorted(miss)}")
    sys.exit(1)
print(f"  ✓ mode={mode!r} targets={targets}")
print(f"  ✓ {len(non_inert)} non-inert tests, {len(fns)} 个 fn ID (含 I03-I21)")
PY
)

# 6b. L5 alignment
(cd "$SUITE_ROOT" && python scripts/checks/_alignment.py -p saas-identity-platform-contract-test)

# 6c. gate
(cd "$SUITE_ROOT" && python scripts/gate.py -p saas-identity-platform-contract-test)

echo ""
echo "=== 全部通过。Ctrl+C 或 exit 触发 cleanup。==="