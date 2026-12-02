// POST /tenants/{t}/members 重建即复用语义断言（2026-11-05 人工测试反馈 + 人裁）。
//
// 背景：sys_user 全局唯一（uk_sys_user_username/email），DELETE 成员只摘
// tenant_member 不删 sys_user（跨租户共享设计）——移除成员后重加同名用户，
// 原实现无条件 INSERT sys_user 撞 23505 → 500。
// 人裁语义（可执行规格，先行于 shared tsp @doc 补记）：
//   1) 移除成员后重加同 username/email → 201 且 **user id 与首次相同**（复用不重建）；
//   2) 在册成员重复 POST 同 username → 409 ALREADY_MEMBER（不重复建关系、不 500）。
// 2026-11-05 落地仓：saas-nextjs；2026-12-02 springboot 同步实装（TDD 红证据在案）。
// 其余后端（react 家族前端无关，后端 aspnetcore/rails/fastapi/kotlin/laravel/go/
// django）同步前未实现该语义（欠账在册：nextjs CHANGELOG 批 16 同步清单）——比对面
// 收窄为已落地仓（M96.F02.I42 收窄同款先例），「同步其他仓」批次落地后移除 filter
// 自动扩回。
//
// 延续 tenant-members-write-2 的模型：uniqueName 防撞、自创自删、teardown 兜底。

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { probeRequest } from "../src/http.js";
import { pathWithParams } from "../src/path.js";
import { ALICE_PARAMS } from "../src/seed.js";
import { type Target, selectedTargets } from "../src/targets.js";
import { uniqueName } from "../src/unique.js";
import { clearCleanups, registerCleanup, runCleanups } from "../src/teardown.js";

const TENANT_ID = ALICE_PARAMS.tenantId;
const USER_BASE = pathWithParams("/api/v1/tenants/{tenantId}/members", { tenantId: TENANT_ID });

const targets: Target[] = selectedTargets();
const live = targets.length >= 2;

describe.skipIf(!live)("M96.F02.I79 POST /tenants/{t}/members 重建即复用（2026-11-05 人裁）", () => {
  beforeAll(() => {
    clearCleanups();
  }, 30_000);
  afterAll(async () => {
    await runCleanups();
  }, 30_000);

  // 比对面收窄：批 16 语义落地仓=nextjs+springboot；其余后端欠账在册，同步批落地后扩回
  const scopedTargets = targets.filter((t) => t.name === "nextjs" || t.name === "springboot");
  for (const target of scopedTargets) {
    it(
      `${target.name} 移除成员后重加同名用户 → 201 且 user id 不变（复用不重建）`,
      { timeout: 30_000 },
      async () => {
        const name = uniqueName("ct-relink");
        const r1 = await probeRequest(target, {
          method: "POST",
          path: USER_BASE,
          body: {
            username: name,
            email: `${name}@contract-test.io`,
            password: "dev-password-123",
          },
        });
        expect([200, 201]).toContain(r1.status);
        const id1 = String((r1.body as Record<string, unknown>).id);
        registerCleanup(
          `relink-del-1:${target.name}`,
          async () => {
            await probeRequest(target, { method: "DELETE", path: `${USER_BASE}/${id1}` });
          },
          { kind: "child" },
        );

        const d = await probeRequest(target, { method: "DELETE", path: `${USER_BASE}/${id1}` });
        expect([200, 204]).toContain(d.status);

        const r2 = await probeRequest(target, {
          method: "POST",
          path: USER_BASE,
          body: {
            username: name,
            email: `${name}@contract-test.io`,
            password: "dev-password-456",
          },
        });
        expect(r2.status).toBe(201);
        expect(String((r2.body as Record<string, unknown>).id)).toBe(id1);
      },
    );

    it(
      `${target.name} 在册成员重复 POST 同 username → 409 ALREADY_MEMBER（不 500）`,
      { timeout: 30_000 },
      async () => {
        const name = uniqueName("ct-dup");
        const r1 = await probeRequest(target, {
          method: "POST",
          path: USER_BASE,
          body: {
            username: name,
            email: `${name}@contract-test.io`,
            password: "dev-password-123",
          },
        });
        expect([200, 201]).toContain(r1.status);
        const id1 = String((r1.body as Record<string, unknown>).id);
        registerCleanup(
          `relink-del-2:${target.name}`,
          async () => {
            await probeRequest(target, { method: "DELETE", path: `${USER_BASE}/${id1}` });
          },
          { kind: "child" },
        );

        const r2 = await probeRequest(target, {
          method: "POST",
          path: USER_BASE,
          body: {
            username: name,
            email: `${name}@contract-test.io`,
            password: "dev-password-123",
          },
        });
        expect(r2.status).toBe(409);
        expect((r2.body as Record<string, unknown>).code).toBe("ALREADY_MEMBER");
      },
    );
  }
});
