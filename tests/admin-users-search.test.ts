// GET /admin/users listSysUsers 平台级用户模糊搜索 + POST /members password 可缺省
// （批 18，2026-11-05 人裁：添加成员 = 选择不在成员中的用户，不创建 sys_user）。
//
// 契约面：
//   1) GET /api/v1/admin/users?query=<contains> → Page<SysUser>（items 无 password 字段）；
//   2) POST /tenants/{t}/members 命中既有 sys_user 且无 password → 201 复用（同 id）；
//   3) POST 无 password 且无命中（新用户）→ 400（创建新用户路径 password 必填）。
//
// 2026-11-05 落地仓：saas-nextjs；2026-12-02 springboot 同步实装（TDD 红证据在案）。
// 其余后端（aspnetcore/rails）同步前未实现该语义（欠账在册：nextjs CHANGELOG 批 18
// 同步清单）——比对面收窄为已落地仓（M96.F02.I42 收窄同款先例），「同步其他仓」批
// 次落地后移除 filter 自动扩回。
//
// 延续 tenant-members-relink 的模型：uniqueName 防撞、自创自删、teardown 兜底。

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { probeRequest } from "../src/http.js";
import { pathWithParams } from "../src/path.js";
import { ALICE_PARAMS } from "../src/seed.js";
import { type Target, selectedTargets } from "../src/targets.js";
import { uniqueName } from "../src/unique.js";
import { clearCleanups, registerCleanup, runCleanups } from "../src/teardown.js";

const TENANT_ID = ALICE_PARAMS.tenantId;
const USER_BASE = pathWithParams("/api/v1/tenants/{tenantId}/members", { tenantId: TENANT_ID });
const ADMIN_USERS = "/api/v1/admin/users";

const targets: Target[] = selectedTargets();
const live = targets.length >= 2;

describe.skipIf(!live)("M96.F02.I78 GET /api/v1/admin/users 多方比对", () => {
  beforeAll(() => {
    clearCleanups();
  }, 30_000);
  afterAll(async () => {
    await runCleanups();
  }, 30_000);

  // 比对面收窄：批 18 语义落地仓=nextjs+springboot；其余后端欠账在册，同步批落地后扩回
  const scopedTargets = targets.filter((t) => t.name === "nextjs" || t.name === "springboot");
  for (const target of scopedTargets) {
    it(
      `${target.name} query 模糊命中自建用户 → 200 Page<SysUser>，items 无 password 字段`,
      { timeout: 30_000 },
      async () => {
        const name = uniqueName("ct-search");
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
          `search-del:${target.name}`,
          async () => {
            await probeRequest(target, { method: "DELETE", path: `${USER_BASE}/${id1}` });
          },
          { kind: "child" },
        );

        const q = await probeRequest(target, {
          method: "GET",
          path: `${ADMIN_USERS}?query=${name}&page=0&pageSize=20`,
        });
        expect(q.status).toBe(200);
        const body = q.body as {
          items: Array<Record<string, unknown>>;
          page: number;
          pageSize: number;
          total: number;
        };
        expect(typeof body.total).toBe("number");
        expect(body.page).toBe(0);
        expect(body.items.some((u) => u.username === name)).toBe(true);
        const hit = body.items.find((u) => u.username === name)!;
        expect(String(hit.id)).toBe(id1);
        // 契约 SysUser 无 password 字段——凭据不外泄
        expect(hit.password).toBeUndefined();
      },
    );

    it(
      `${target.name} 命中既有用户无 password → 201 复用；无命中无 password → 400`,
      { timeout: 30_000 },
      async () => {
        const name = uniqueName("ct-nopwd");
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
          `nopwd-del:${target.name}`,
          async () => {
            await probeRequest(target, { method: "DELETE", path: `${USER_BASE}/${id1}` });
          },
          { kind: "child" },
        );

        // 摘掉成员关系后，无 password 重加（命中既有 sys_user）→ 201 复用同 id
        await probeRequest(target, { method: "DELETE", path: `${USER_BASE}/${id1}` });
        const r2 = await probeRequest(target, {
          method: "POST",
          path: USER_BASE,
          body: { username: name, email: `${name}@contract-test.io` },
        });
        expect(r2.status).toBe(201);
        expect(String((r2.body as Record<string, unknown>).id)).toBe(id1);

        // 无命中（全新用户名）无 password → 400 BAD_REQUEST（创建新用户路径仍必填）
        const ghost = uniqueName("ct-ghost");
        const r3 = await probeRequest(target, {
          method: "POST",
          path: USER_BASE,
          body: { username: ghost, email: `${ghost}@contract-test.io` },
        });
        expect(r3.status).toBe(400);
        expect((r3.body as Record<string, unknown>).code).toBe("BAD_REQUEST");
      },
    );
  }
});
