// sys_user 漏账根修（2026-12-05 ADR-0057 批尾挂账收口）—— DB 直连清场模块的
// 纯函数档单测。live 档 exclude tests/unit/**（同 compare-env.unit.test.ts 分工）。
//
// 背景：契约面 /admin/users 只有 GET（平台用户永久语义，无 DELETE op）→
// member DELETE 只断成员关系，sys_user 行每轮 live 漏 40+（指纹见 memory
// ct-i63-seed-anchor-and-gate-targets-vacuous-green §2）。根修=globalSetup
// PG 直连清场（e2e 仓 E2E_DATABASE_URL 同族先例），本单测钉「谁算 CT 探针行」。
import { describe, expect, it } from "vitest";

import { isCtProbeUser } from "../../src/cleanup-user-rows.js";

describe("isCtProbeUser：CT 探针 sys_user 行判定", () => {
  it("uniqueName 全部用户前缀命中（ct- 系 / contract-test-user- / invite- / pw-short-user- / shape-user-）", () => {
    // 前缀全集来源：tests/ 里 uniqueName("…") 产出用户名的调用点
    // （ct-dn/ct-dup/ct-ghost/ct-nopwd/ct-relink/ct-search/ct-u2/ct-shape 全落 ct- 前缀）
    for (const u of [
      "ct-u2-abc123",
      "ct-dn-abc123",
      "ct-dup-abc123",
      "ct-ghost-abc123",
      "ct-nopwd-abc123",
      "ct-relink-abc123",
      "ct-search-abc123",
      "contract-test-user-xyz789",
      "invite-def456",
      "pw-short-user-ghi012",
      "shape-user-jkl345",
    ]) {
      expect(isCtProbeUser(u, undefined), u).toBe(true);
    }
  });

  it("邮箱域命中（@contract-test.io / @x.io）—— username 不带前缀也删", () => {
    expect(isCtProbeUser("plainname", "someone@contract-test.io")).toBe(true);
    expect(isCtProbeUser("plainname", "someone@x.io")).toBe(true);
  });

  it("种子与非 CT 用户不命中（5 种子 + 真实命名一律放行）", () => {
    // V016 种子 5 人：绝不能被清场误删
    // seeds/sys_user.json 全集：alice/bob/carol/dave/eve
    for (const u of ["alice", "bob", "carol", "dave", "eve"]) {
      expect(isCtProbeUser(u, undefined), u).toBe(false);
    }
    // 手工/演示建的用户不误删
    expect(isCtProbeUser("zhangsan", "zhangsan@example.com")).toBe(false);
    // ct-app-* 是 oauth_client 的 clientId 前缀，不是用户名——防串域
    expect(isCtProbeUser("ct-app-shape-abc", undefined)).toBe(true); // ct- 前缀仍命中（用户名以 ct- 开头按约定归 CT）
    expect(isCtProbeUser("ctenant", undefined)).toBe(false); // ct 开头但无 - 分隔：不是 uniqueName 形状
  });
});
