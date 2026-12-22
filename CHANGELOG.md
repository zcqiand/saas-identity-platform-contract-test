# CHANGELOG

格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [Unreleased]

- feat(ct): **CONTRACT_TARGETS 七目标对齐 + start-family.sh 七后端一键（2026-12-22 人裁）**：
  「saasp CT 的 trace_env 要么跟 lab 一样的后端，要么就一个 nextjs 基准」——裁定取前者
  （lab 口径=已注册后端全量；nextjs 单基准不成立：比对基准无对照组，四方比对面空转）。
  ①stack.json trace_env `CONTRACT_TARGETS` `aspnetcore,springboot,nextjs,rails` →
  `nextjs,aspnetcore,springboot,rails,fastapi,go,django`（人手改，rails 注册先例 529ea1c
  同形；fastapi 5107/go 5111/django 5113 三仓 targets.ts 注册面 REQ-2026-046 批已在）；
  ②scripts/start-family.sh 5 后端 → 7 后端：fastapi（anaconda python 绝对路径 +
  uvicorn SelectorEventLoop 守卫 + set -a source .env.local）、go（inline env + go run
  ./cmd/server，DATABASE_URL 继承 step 2.5 PG 五件套）、django（anaconda python +
  runserver --noreload，DB-First 不 migrate）三块起服 + gen-shared 三行 + healthcheck
  三行 + 端口 preflight/cleanup 扩 5107/5111/5113（cleanup 增按端口清 go 临时二进制）；
  ③vitest 步补 `CONTRACT_CLEANUP_PG_URL`（ADR-0057 fail-fast 键，本地起服配方自足）；
  ④python 钉 anaconda 全局解释器绝对路径（裸 `python` 落 PATH 另一解释器 →
  ModuleNotFoundError: uvicorn，2026-12-22 实付）。
  **首航收官：7 后端（本机 PG 127.0.0.1:54321/saas_dev 共库）live 收敛 329/329 全绿，
  mode=live、298 non-inert、71 fn ID；fastapi/go/django 首过比对面零真分叉。**
  首航二红皆假红：缺 CONTRACT_CLEANUP_PG_URL（上③）；I10 members 比对红=5101 nextjs
  活体 NODE_ENV=test 污染连 saas_test（杀进程干净重启即愈，指纹入 nextjs-ledger 变体二）。
  兄弟仓同步清单：lab-management-system-contract-test（trace_env 7 目标已先行；
  start-family.sh 同批扩块候选另批——lab 侧起服配方在 conventions doc）。
  suite 侧同批：docs/conventions/contract-test-run-live.md saasp 满档口径更新。

- feat(ct): **靶面补 kotlin:5109/laravel:5110/django:5113 注册（2026-12-15，REQ-2026-046 baseline CI 前置批 Task 4）**：①`src/targets.ts` TARGETS 照现有条目完整形状（saas 条目带 `inMemory: false`）补 `kotlin`（X09 扩展槽，http://localhost:5109）、`laravel`（X10 扩展槽，http://localhost:5110）、`django`（X17 扩展槽，http://localhost:5113），端口引 families/saas.md 值表——仅注册声明面，CI job 声明 `CONTRACT_TARGETS` 含对应名字时才真打（本批不动 stack.json/ci.yml 声明面，行为零变化）；②`tests/compare.test.ts` 端口表断言扩「九个目标」（keys 排序清单 + `:5109`/`:5110`/`:5113` 断言）+ selectedTargets readEnv 注入新 3 例（`CONTRACT_TARGETS=nextjs,kotlin`/`nextjs,laravel`/`nextjs,django`，声明含基准 nextjs，断言返回 baseUrl 精确值 + inMemory=false）。验证链：TDD 红绿（红 4 例=kotlin/laravel/django unknown-name TargetError ×3 + 端口表清单缺名 ×1 → 实现 → 20/20 绿）+ 全套件单测 92 过/93 skip + tsc exit 0。兄弟仓同步清单：lab-management-system-contract-test（Task 3 同形状已先行落地 8b9d63b，各自端口值）。
- feat(ct): 比对基准钉死 nextjs——oracle 按名选择+声明缺基准 fail-fast
  （REQ-2026-046，2026-12-15 人裁；lab-management-system-contract-test 同 REQ
  a6e2247 已先行落地，本仓为 saas 侧镜像）：`src/targets.ts` 新具名导出
  `BASELINE_TARGET = "nextjs"`；`src/compare.ts` `compareStatuses`/`compareBodies`
  oracle 从 probes[0] 改按名找基准（新私有 `pickBaseline`），缺失抛
  「基准 nextjs 缺失」，throw 优先于 length<2 早退；`selectedTargets` 非 unit
  模式声明缺 nextjs → `TargetError` fail-fast（readEnv 注入路径同样生效）。
  既有 fixture「含内存 fixture 剔 ID」「ID 参与比对」probe 集补 nextjs 基准位
  （断言不变）。前置核查：CONTRACT_TARGETS 全部声明面（stack.json
  `aspnetcore,springboot,nextjs,rails` / ci.yml `nextjs,aspnetcore,springboot`）
  均含 nextjs。本仓无 rules 通道，lab 侧 M06/M04 空转比对摘除轮无对应面。

- chore(移除 schemathesis 模糊测试设施，2026-12-08 人裁)：用户令「schemathesis 目前
  在本案例中没有什么用，请从 contract-test 移除」——整体退役 `schemathesis/`
  （run.py / config.toml / requirements.txt）与 `docs/conventions/schemathesis.md`；
  package.json 删 `test:schemathesis` 脚本；.gitignore 删三段 schemathesis 条目；
  ARCHITECTURE.md 随批（技术栈句 / 架构图 ST 节点与 OAS→ST 边 / 关键边界解读 /
  组件表模糊测试行 / shared 依赖清单 / 测试产物行）。vitest 断言面零触碰——
  本仓的「同输出」比对全在 `tests/`，schemathesis 从未进 L4 门与 CI
  （stack.json trace_cmd = vitest；历史跑法纯手动 `npm run test:schemathesis`）。
  本地 `.schemathesis/` 缓存与 `schemathesis-report/` 运行时产物一并清盘。
  `docs/requirements/REQ-2026-011` 提及保留不动（历史批次记录）。
  lab-management-system-contract-test 仓同款设施在册，是否同批退役待人裁。

- fix(ci.yml 补 CONTRACT_CLEANUP_PG_URL，2026-12-08)：vitest globalSetup live 档
  fail-fast（「live 档含真后端靶但缺 CONTRACT_CLEANUP_PG_URL——不兜底」）随
  sys_user 探针行清场根修批（ba841bf）上线，但 ci.yml 未同批灌键——run 47981878145
  （ba841bf）与 48011697513（17c1c72）连续两红；本地门禁因手动 export 该键掩盖了
  workflow 漏键。修复=job 级 env 补 `CONTRACT_CLEANUP_PG_URL: postgresql://saas:saas@localhost:5432/saas`
  （与 service PG 同 DSN）。

- test(oauth authorize scope 断言补面，2026-12-08 人裁③ 同批)：`oauth.test.ts`
  I26 describe 新增用例「缺/空 scope → 4xx 验证层拒绝」——shared
  AuthorizeCodeRequest.scope 改必填（@minLength(1)，0aa9bf7）后，缺/空 scope
  必须在验证层拒绝（不落 code 行）；期望码 per-target map：400 缺省（nextjs
  zod min(1) / aspnetcore [Required]+minLength / springboot @NotNull+@Size /
  rails·laravel 手工校验），fastapi=422（pydantic 语义）。随各后端回放落地
  逐靶 live 实证（最终三靶 CONTRACT_TARGETS=nextjs,aspnetcore,springboot）。

- test(invitations describe 随 shared op 退役整块删除，2026-12-08 人裁① 同批)：
  shared 0aa9bf7 已移除 `inviteTenantUser`（POST /tenants/{t}/members/invitations，
  全家族退役裁定）——本仓 `tenant-members-write-2.test.ts` I42 describe（含
  invitationTargets filter、invited Map、registerCleanup teardown）整块删除；
  原 I42/I43 的「收窄三后端比对 + shared 退役挂账另批」注记随之销账（挂账已还）。
  DELETE 覆盖不丢：原嵌套 I43（端点 M00.F02.I05 仍在契约）改**自建行独立
  describe**（ensureUser 建行 → DELETE 200/204 → 重复删 404/200/204 幂等 →
  摘 ctx 兜底），不再依赖 invitations 产物。前批 I42/I43 收窄条目（2026-12-02
  人裁 A）至此全额闭环。兄弟仓同步清单：shared（0aa9bf7 契约本体）/各后端回放
  各自批次；本仓同批另见人裁② 断言补面条目。

- test(M00.F04.I03 PUT 无效 menuId → 400 断言补面，2026-12-08 人裁② 同批)：
  `tenant-role-menus-write.test.ts` 新 describe 钉 nextjs 未知 menuId（UUID 形状合法、
  sys_menu 无行）→ 400——被测端 nextjs 同日修复（FK 23503 裸 500 → 前置存在性校验
  400 MENU_NOT_FOUND，见 nextjs CHANGELOG）。断言面收 nextjs+springboot（后者
  GlobalExceptionHandler 天然 400，live 实证）；其余后端（aspnetcore/rails/fastapi/go）
  行为未钉不入面，各自补齐后再扩入 targets。live 双靶 7/7 绿实测（CONTRACT_TARGETS=
  nextjs,springboot + CONTRACT_CLEANUP_PG_URL=saas_dev；describe 双靶执行满足
  live-floor ≥2 硬门）。400=校验拒绝未落写，grant 终态不受污染，无需还原。

- fix(M96.F02.I63 分页假红候选收口 + sys_user 漏账根修，2026-12-05 批)：
  两件批尾挂账同批清偿（引言均出自 ADR-0057 两态批终审/指纹）。
  ① **I63 按 ID 精查**：原取 `?page=0&pageSize=100` 按 created_at DESC——CT 租户
  累积逼近 100 时种子行翻出首屏假红（lab e2e「首屏窗口×数据累积」同族）。改走
  `GET /admin/tenants/{id}` 详情 op（种子 UUID=家族固定 fixture，src/seed.ts 与
  V016 同源）逐靶绝对断言——与列表窗口/排序彻底解耦。机制红证在案：pageSize=2
  四靶 live 全红「缺种子 acme/initech 行」；修后四靶 live 23/23 绿。describe
  标题端点锚同步换 `{id}` 形（I31/I62 已覆盖同端点，list 面由 I29/I60/I61 覆盖，
  L2 覆盖数不变）。
  ② **sys_user 漏账根修**：契约 `/admin/users` 只有 GET（平台用户永久语义，无
  DELETE op）→ member DELETE 断不尽用户行，每轮 live 漏 40+（contract-test-user-*/
  ct-*/invite-*/shape-user-*）。根修=globalSetup PG 直连清场（e2e 仓
  E2E_DATABASE_URL 直连先例；比对面仍全黑盒 HTTP，本模块只做残留清理）：
  新 `src/cleanup-user-rows.ts`（pg 依赖 + npmmirror），child→parent 序删
  member_role→member→refresh_token→access_token→code→sys_user，事务包裹；
  匹配=uniqueName 用户名前缀全集 + @contract-test.io/@x.io 邮箱域（比口头配方
  「NOT IN 种子5人」保守，不误删非 CT 行）。新 env `CONTRACT_CLEANUP_PG_URL`
  fail-fast 无兜底（live 档含真后端靶即必需；msw-only 档跳过；本机家族值
  postgresql://postgres:postgres@127.0.0.1:54321/saas_dev）。端到端实证：
  Run1 写测试 live 实漏 8 行 → Run2 globalSetup 清 8 行 + 报数，库面归 5 种子。
  单测档 `tests/unit/cleanup-user-rows.unit.test.ts`（isCtProbeUser 钉面）；
  全门 L0-L5 exit 0。
  兄弟仓同步清单：无（本批纯 CT 测试基建，契约面/后端/前端零改动）。
- fix(M96.F02.I63 种子锚两态绝对断言 2026-12-05 人裁，suite ADR-0057)：
  `admin-tenants.test.ts` 新增 I63 块——种子锚绝对真值逐 target 钉面
  （acme→active、initech→suspended）。背景：compareBodies 只查跨后端一致性，
  全家族一致地错照样绿（本批引信：nextjs 2=suspended 与 shared 灌库 initech=3
  错位、rails/laravel/fastapi/springboot 读侧恒 active——四方同病共泳）。
  红证注记：后端修复波同批先于本断言落盘，rails/nextjs dev 热重载即时吃到
  修复，「先红于未修后端」不可复制——按 plan 预案以「全仓修齐 + 重浇后 live
  绿」为绿灯条件；出红区 --force 人批与 prod UPDATE 合并收官问人。
  收官回执（同日）：人批三件全落——①--force 出红区 ②prod UPDATE 已执行
  （UPDATE 1 行 initech 3→0，金标同刻重打）③最终态四靶 live trace 256/256
  含 I63 全靶、全门 L0-L5 exit 0（途中拔掉 5101 三天陈旧 nextjs 伪影：env 指
  saas_test 致比对假分歧，指纹入 memory）。
  兄弟仓同步清单：shared / nextjs / springboot / fastapi / rails / laravel /
  aspnetcore / django 同批两态收敛。
  终审（fable QUALITY PASS + SPEC PASS，零 Critical/Important）挂账 deferred：
  I63 取 `?pageSize=100` 按 created_at DESC——CT 租户累积逼近 100 时种子行
  翻出首屏假红（lab e2e「首屏窗口×数据累积」同族），另批改按 tenantKey 精查
  或放大 pageSize。
- feat(REQ-2026-038) 同批同步 + 历史遗漏补提交：
  - **I42/I43 邀请比对收窄**（2026-12-02 人裁 A，依据=nextjs 邀请链本仓退役 2026-11-04 人裁）：`tenant-members-write-2.test.ts` I42/I43 收窄 targets 去 nextjs（nextjs 退役邀请链，改「搜索选人直建」——admin/users 模糊搜索 + POST members 复用）；function-tree/flow/design 三 docs 同批注记（tree-change 提案两轮，sha ea39b2dd/46afd0fa）。shared tsp invitations op 退役**挂账另批**走人批正门（ADR-0029）。
  - **历史遗漏补提交**（批 16/18，2026-11-05）：`tests/admin-users-search.test.ts`、`tests/tenant-members-relink.test.ts`——nextjs 侧批 16/18 CHANGELOG 声称「CT 同 commit 同步/已随本批提交」但 CT 仓从未入库（untracked 实况），本批补提交。与 nextjs REQ-2026-038 提交同批收口。
  - **批16/18 比对面收窄 + 树行补登**（2026-12-02，I42 收窄同款先例）：live 全量实证两文件 12 用例红于 aspnetcore/springboot/rails（批16/18 语义落地仓=nextjs，其余后端未实现=既定欠账）——`M96.F02.I78`（GET /admin/users 多方比对）/`M96.F02.I79`（POST members 重建即复用）两树行 tree-change 正门补登（token sha 18b9630b）；两文件标题换真 ID（上批 admin-users 临时凑的 M01.F05.I01 树里不存在=挂错号，一并正名）；比对面收窄 filter=已落地仓——**springboot 同批实装批16/18 两语义**（其仓 feat M00.F02.I02/M01.F05.I01，TDD 红证据在案），比对面=nextjs+springboot（floor≥2 达标）；「同步其他仓」批落地后移除 filter 自动扩回。
- chore(rename): 系统显示名统一（suite 全家族批）——「实验室管理系统」→「建筑工程实验室管理系统」；「身份平台」名称位（标题/品牌/包描述/UI 标签）→「SaaS 多租户多应用身份平台」，行文短称保留。同批兄弟仓同节奏提交。
