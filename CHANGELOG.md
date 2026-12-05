# CHANGELOG

格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [Unreleased]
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
