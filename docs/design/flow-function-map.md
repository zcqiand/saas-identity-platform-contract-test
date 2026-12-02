# 流程与功能对齐 — SaaS 多租户多应用身份平台契约一致性验证仓

> 人填、人评审。机器只检查引用的功能 ID 是否存在。
> 评审时把流程图投出来，逐行念「这一步靠哪些功能完成」。念不出来的行，
> 要么流程是空的，要么功能是缺的。这就是对齐的全部意义。

## FLOW-01 （主流程名）

```mermaid
flowchart TD
    S01[S01 ] --> S02[S02 ]
```

| 步骤 | 名称 | 角色 | 输入 | 输出 | 状态流转 | 支撑功能子项 |
|---|---|---|---|---|---|---|
| S01 | | | | | | |

### 评审时问这四个问题

1. 有没有哪个步骤的「支撑功能子项」是空的？→ 功能缺失，或这一步不该存在
2. 有没有功能子项从头到尾没出现在任何流程里？→ 见下方孤儿清单
3. 状态流转列里的状态名，和代码里的枚举一致吗？→ 不一致就是两套真相
4. 退回路径都画了吗？→ 只画正向流程，会漏掉一半功能

### 孤儿功能

不在任何流程里但合法的功能。**没解释的孤儿 = 没人要的功能。**

| 功能 ID | 为什么合法 |
|---|---|
| M96.F01.I01 | normalize 契约的 VOLATILE 档（token / jti 默认剔除）。由 harness 私有常量 `ALWAYS_VOLATILE` 提供，无流程视角——它是「同输出」判定的输入，不是任何业务流程的步骤。 |
| M96.F01.I02 | normalize 契约的 FORMAT 档（日期归一）。harness 私有函数 `normalizeDate` 提供；前端读到的字段形态由 OpenAPI 串联，不经业务流。 |
| M96.F01.I03 | normalize 契约的 FORMAT 档（缺失 ≡ 显式 null）。harness `normalize` + `stable` 实现；Spring `NON_ABSENT` 与 ASP.NET 默认输出的方言差在同一处吃掉。 |
| M96.F01.I04 | normalize 契约的 FORMAT 档（递归 key/数组排序）。harness `stable` 实现；字段顺序契约在 OpenAPI 层定，不入流程。 |
| M96.F02.I01 | 四方比对方法论规则（status 全等判定）。`compareStatuses` 实装；前端的 try/catch 分支由状态码决定，但「判定状态码分不分叉」这条规则本身不挂流程。 |
| M96.F02.I02 | 四方比对方法论规则（normalize 后 body 全等）。`compareBodies` 实装；只报第一处分叉是 ADR-0015 设计选择，不在流程里。 |
| M96.F02.I03 | 读端点四方比对（GET /me/tenants）。读操作无业务流程，「同时打 4 端」直写在 `tests/me-tenants.test.ts`，harness 自闭环。 |
| M96.F02.I04 | 读端点四方比对（GET /me）。CurrentUser 单对象；memberships 数组走 normalize 排序后比对，harness 自闭环。 |
| M96.F02.I05 | 读端点四方比对（GET /me/menus）。map<string, EffectiveMenuNode[]>；key 排序由 normalize 处理，harness 自闭环。 |
| M96.F02.I06 | 读端点四方比对（GET /apps/{code}）。公开 AppPublicInfo；带 Bearer 探。匿名路径独立 describe 留待下一批。 |
| M96.F02.I07 | 读端点四方比对（GET /tenants/{t}/roles）。分页包装；envelope + items 必填字段名集合，harness 自闭环。 |
| M96.F02.I08 | 读端点四方比对（GET /tenants/{t}/roles/{r}）。单 Role；`roleId` 与查询参数一致性断言，harness 自闭环。 |
| M96.F02.I09 | 读端点四方比对（GET /tenants/{t}/roles/{r}/menus）。RoleMenuGrant 单对象；`menuIds[]` 数组归一化后比对，harness 自闭环。 |
| M96.F02.I10 | 读端点四方比对（GET /tenants/{t}/users）。分页包装；`roleIds[]` 必填 + 数组类型断言。注：家族约定 `users.role_ids` 列为冗余占位（见 memory `users-role-ids-redundant-authoritative-memberships`），真值在 `tenant_memberships`——本端点比对走 normalize，4 后端都从 memberships 取真值时此字段自动相等。 |
| M96.F02.I11 | 读端点四方比对（GET /tenants/{t}/users/{u}）。单 User；`username === "alice"` + 4 数组必填，harness 自闭环。 |
| M96.F02.I12 | 读端点四方比对（GET /tenants/{t}/audit-events）。分页包装；items 数据走 dynamicDrop（occurredAt/metadata/actorUserId/targetUserId/items/total），envelope (`page`, `pageSize`) 比对。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I13 | 读端点四方比对（GET /tenants/{t}/audit-events/by-user/{u}）。by-user 过滤；同 I12 envelope 比对策略，harness 自闭环。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I14 | 读端点四方比对（GET /tenants/{t}/audit-events/retention）。单对象 `{retentionDays: number}`；无流程视角，harness 自闭环。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I15 | 读端点四方比对（GET /tenants/{t}/api-keys）。分页包装；envelope + items 字段集合，数据不参与比对（写端点批次累积）。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I16 | 写端点四方比对（POST /tenants/{t}/api-keys）。流程视角无法表达「同时打 4 端」，声明即直写在 `tests/tenant-api-keys-write.test.ts`，harness 自闭环。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I17 | 写端点四方比对（POST /tenants/{t}/api-keys/{k}/revoke）。与 I16 同处直写，harness 自闭环。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I18 | 写端点副作用验证（audit_events 出现 api_key_created/revoked）。副作用断言依赖 250ms buffer + `metadata.apiKeyId` 过滤，独立于任何业务流。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I19 | 写端点四方比对（POST /tenants/{t}/users，status 固定 active）。status:active 契约面不可在 OpenAPI 表达（CreateUserRequest 无 status 字段），harness 直写断言，跨切元能力。 |
| M96.F02.I20 | 写端点四方比对（PUT /tenants/{t}/roles/{r}/menus，整批替换 setRoleMenus）。harness 直写，独立于任何业务流。 |
| M96.F02.I21 | 写端点四方比对（DELETE /tenants/{t}/api-keys/{k}，硬删 + 幂等返 204 / 404）。与 I03 revoke 软删并存；幂等语义契约面不可在 OpenAPI 表达，harness 直写断言。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I22 | auth 端点四方比对（POST /auth/login）。认证面比对无业务流程承载，「同时打 4 端」直写在 `tests/auth.test.ts`，harness 自闭环。 |
| M96.F02.I23 | auth 端点四方比对（POST /auth/logout）。同上，harness 自闭环。 |
| M96.F02.I24 | ~~auth 端点四方比对（POST /auth/refresh，rotate 语义）~~（端点删除 saas-2026-09-16-003） |
| M96.F02.I25 | ~~auth 端点四方比对（POST /auth/oidc/callback 错误分支）~~（端点删除 saas-2026-09-16-003） |
| M96.F02.I26 | OAuth 端点四方比对（POST /oauth/authorize）。code 一次性随机值 drop 后比对，harness 自闭环。 |
| M96.F02.I27 | OAuth 端点四方比对（POST /oauth/token）。token 剔除 shape 比对 + code 重放 400，harness 自闭环。 |
| M96.F02.I28 | me 端点四方比对（POST /me/tenants/{t}/switch）。切租户签发新 token，harness 自闭环。 |
| M96.F02.I29 | admin 读端点四方比对（GET /admin/tenants）。分页 shape，harness 自闭环。 |
| M96.F02.I30 | admin 写端点四方比对（POST /admin/tenants）。唯一化 code 防共库撞唯一约束，harness 自闭环。 |
| M96.F02.I31 | admin 读端点四方比对（GET /admin/tenants/{id}）。含不存在 id → 404 全等，harness 自闭环。 |
| M96.F02.I32 | admin 写端点四方比对（PATCH /admin/tenants/{id}）。updatedAt 必填断言，harness 自闭环。 |
| M96.F02.I33 | admin 写端点四方比对（DELETE /admin/tenants/{id}）。硬删 + 幂等，harness 自闭环。 |
| M96.F02.I34 | roles 写端点四方比对（POST /tenants/{t}/roles）。唯一化 code；teardown DELETE 兜底，harness 自闭环。 |
| M96.F02.I35 | roles 写端点四方比对（PATCH /tenants/{t}/roles/{r}）。含 404 全等分支，harness 自闭环。 |
| M96.F02.I36 | roles 写端点四方比对（PUT /tenants/{t}/roles/{r}/permissions）。permissionIds 集合语义，harness 自闭环。 |
| M96.F02.I37 | roles 写端点四方比对（DELETE /tenants/{t}/roles/{r}）。硬删 + 幂等，harness 自闭环。 |
| M96.F02.I38 | role-menus 写端点四方比对（DELETE /tenants/{t}/roles/{r}/menus 清空）。seed 共享 role 先记原状后还原（I20 同模式），harness 自闭环。 |
| M96.F02.I39 | users 写端点四方比对（PATCH /tenants/{t}/users/{u}）。自建行改 displayName，harness 自闭环。 |
| M96.F02.I40 | users 写端点四方比对（PUT /tenants/{t}/users/{u}/roles）。authoritative 在 memberships，GET 复核，harness 自闭环。 |
| M96.F02.I41 | users 写端点四方比对（PATCH /tenants/{t}/users/{u}/status）。active↔suspended 往还原，harness 自闭环。 |
| M96.F02.I42 | users 写端点多方比对（POST /tenants/{t}/users/invitations）。status=invited 契约面（与 I19 的 active 分工），harness 自闭环。比对收窄 targets 去 nextjs（nextjs 邀请链本仓退役，2026-11-04 人裁）。 |
| M96.F02.I43 | users 写端点多方比对（DELETE /tenants/{t}/users/{u}）。删 I42 邀请行 + 幂等，harness 自闭环。随 I42 收窄。 |
| M96.F02.I44 | admin-apps 读端点四方比对（GET /admin/apps）。分页 shape，msw 不共库 drop items/total，harness 自闭环。 |
| M96.F02.I45 | admin-apps 写端点四方比对（POST /admin/apps）。唯一化 code，harness 自闭环。 |
| M96.F02.I46 | admin-apps 读端点四方比对（GET /admin/apps/{appId}）。含 404 全等，harness 自闭环。 |
| M96.F02.I47 | admin-apps 写端点四方比对（PATCH /admin/apps/{appId}）。updatedAt 必填，harness 自闭环。 |
| M96.F02.I48 | admin-apps 写端点四方比对（DELETE /admin/apps/{appId}）。硬删 + 幂等，harness 自闭环。 |
| M96.F02.I49 | admin-apps 写端点四方比对（PATCH /admin/apps/{appId}/status）。active↔disabled 往还原，harness 自闭环。 |
| M96.F02.I50 | admin-menus 读端点四方比对（GET /admin/apps/{appId}/menus）。seed 扁平数组 shape，harness 自闭环。 |
| M96.F02.I51 | admin-menus 写端点四方比对（POST /admin/apps/{appId}/menus）。自建 A/B 对不碰 seed 行，harness 自闭环。 |
| M96.F02.I52 | admin-menus 读端点四方比对（GET /admin/apps/{appId}/menus/{menuId}）。含 404 全等，harness 自闭环。 |
| M96.F02.I53 | admin-menus 写端点四方比对（PATCH /admin/apps/{appId}/menus/{menuId}）。harness 自闭环。 |
| M96.F02.I54 | admin-menus 写端点四方比对（DELETE /admin/apps/{appId}/menus/{menuId}）。硬删 + 幂等，harness 自闭环。 |
| M96.F02.I55 | admin-menus 结构维护四方比对（PUT …/menus/{menuId}/reorder）。A/B 换序 Menu[] 响应，harness 自闭环。 |
| M96.F02.I56 | admin-menus 结构维护四方比对（PATCH …/menus/{menuId}/parent）。parentId 回带 + 还原顶级，harness 自闭环。 |
| M96.F02.I57 | api-keys 写端点四方比对（POST …/api-keys/{k}/rotate）。新 prefix/secret ≠ 旧值断言，harness 自闭环。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I58 | audit 写端点四方比对（POST …/audit-events/export）。downloadUrl 含随机成分 drop 后 shape，harness 自闭环。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I59 | audit 写端点四方比对（PUT …/audit-events/retention）。共享状态先读原值后还原，harness 自闭环。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I60 | `GET /admin/tenants` 分页 defaults 契约面（不传 ?page/?pageSize → page=0, pageSize=20 全等）。从 I29 拆出的「0-indexed defaults」子锚点，独立断言；harness 直写，无业务流承载。 |
| M96.F02.I61 | `GET /admin/tenants` 显式分页回显（?page=1&pageSize=2）。从 I29 拆出的「回显一致」子锚点，harness 直写，独立于任何业务流。 |
| M96.F02.I62 | `GET /admin/tenants/{id}` 404 ErrorResponse envelope shape。从 I31 拆出的「前端 catch 分支依赖的 envelope」子锚点，harness 直写，跨切元能力。 |
| M96.F02.I63 | `GET /admin/apps` 显式分页回显（?page=1&pageSize=2）。从 I44 拆出的「回显一致」子锚点，harness 直写，独立于任何业务流。 |
| M96.F02.I64 | `POST /admin/apps` 缺必填字段错误分支（空 body → 4xx + envelope）。从 I45 拆出的「错误分支契约面」子锚点，harness 直写，跨切元能力。 |
| M96.F02.I65 | `GET /admin/apps/{appId}` 404 ErrorResponse envelope shape。从 I46 拆出的「前端 catch 分支依赖的 envelope」子锚点，harness 直写，跨切元能力。 |
| M96.F02.I66 | `GET /admin/apps/{appId}/menus/{menuId}` 404 ErrorResponse envelope shape。从 I52 拆出的「前端 catch 分支依赖的 envelope」子锚点，harness 直写，跨切元能力。 |
| M96.F02.I67 | `POST /tenants/{t}/roles` 缺必填字段错误分支（空 body → 4xx + envelope）。从 I34 拆出的「错误分支契约面」子锚点，harness 直写，跨切元能力。 |
| M96.F02.I68 | `PATCH /tenants/{t}/roles/{r}` 404 ErrorResponse envelope shape。从 I35 拆出的「前端 catch 分支依赖的 envelope」子锚点，harness 直写，跨切元能力。 |
| M96.F02.I69 | `POST /tenants/{t}/users` 缺必填字段错误分支（空 body → 4xx + envelope）。从 I19 拆出的「错误分支契约面」子锚点，harness 直写，跨切元能力。 |
| M96.F02.I70 | `PATCH /tenants/{t}/users/{u}` 404 ErrorResponse envelope shape。从 I39 拆出的「前端 catch 分支依赖的 envelope」子锚点，harness 直写，跨切元能力。 |
| M96.F02.I71 | `GET /tenants/{t}/users ?status=` 过滤（合法枚举 → 200 + envelope 全等；不比 items）。从 I10 拆出的「query filter 契约面」子锚点，harness 直写，跨切元能力。 |
| M96.F02.I72 | `GET /tenants/{t}/audit-events ?action=` 过滤（合法枚举 → 200 + envelope 全等；不比 items）。从 I12 拆出的「query filter 契约面」子锚点，harness 直写，跨切元能力。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F02.I73 | `GET /tenants/{t}/audit-events ?actorUserId=` 过滤（合法 UUID → 200 + envelope 全等；不比 items）。从 I12 拆出的「query filter 契约面」子锚点，harness 直写，跨切元能力。【2026-09-10 已废弃：SSOT b749c18 下线 api-keys/audit-events 域，测试已删 3ed021e/3ed8151】 |
| M96.F03.I01 | harness 目标端口声明（`src/targets.ts` `TARGETS`）。跨切元能力，端口是 conventions §6 显式字面量；套件既不消费也无业务流程「声明端口」一步。 |
| M96.F03.I02 | harness 「声明即必须可达」不变量（`src/targets.ts` `selectedTargets` + `TargetError`）。跨切不变量的执行点，不挂流程。 |

---

> **2026-08-31 注（本批未清理的 7 条「无测试引用」）：** 豁免后 L5 仍残留的 7 条均源于
> `tests/fnReporter.ts` `loadNamespaces()` 在 `split('|')` 后从 `cells[0]`（恒为空串）取命名空间，
> 导致 `all.filter(id => namespaces.has(id.slice(0, 2)))` 恒为 `[]`，非 inert 测试 fn 全丢 trace。
> 实际 `tests/normalize.test.ts` / `tests/compare.test.ts` 的 describe 名里均含 `M96.F01.I0X` / `M96.F02.I01.I02`，
> trace.json 漏记是 reporter bug，不是测试缺失。修 `fnReporter` 属下一批范畴，本批不动。

## FLOW-02 （异常流程名）

> 异常流程单独成表，否则它承载的功能永远是孤儿。
