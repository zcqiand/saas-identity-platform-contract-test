// sys_user 漏账根修（2026-12-05 ADR-0057 批尾挂账收口）—— PG 直连清场。
//
// 为什么走 DB 直连而不是 HTTP（cleanup-pg.ts 的 ADR-0015 黑盒守则在此豁免）：
//   契约 /admin/users 只有 GET listSysUsers（平台用户永久语义，无 DELETE op，
//   见 shared tsp/routes/admin-users.tsp）→ member DELETE 只断成员关系，
//   sys_user 行 API 面不可删。每轮 live 全量漏 40+（contract-test-user-* /
//   ct-* / invite-* / shape-user-*），累积放大分页/排序比对漂移。本模块只做
//   残留清理，不参与任何契约断言——比对仍全走 HTTP 黑盒。
//   先例：e2e 仓 E2E_DATABASE_URL 直连灌种子（src/global-setup.ts）。
//
// 调用点：tests/globalSetup.ts——live 档（CONTRACT_TARGETS 含非 inMemory 靶）
// 在 cleanupAllProbeRows 之后跑一次，下次 run 进 describe 前 sys_user 已干净。
// 四靶共库前提（live 指纹在案：一台指错库即假分歧）→ 全靶只扫一次。
//
// 删除顺序 teardown.ts 同款「child → parent」（drizzle 声明的 cascade 在 PG
// 真库部分 FK 没建上，不能依赖）：
//   tenant_member_role → tenant_member → oauth_refresh_token →
//   oauth_access_token → oauth_code → sys_user
//
// 匹配：uniqueName 前缀（src/unique.ts `${prefix}-${tag}` 形状）+ 邮箱域。
//   比批内口头配方「username NOT IN (种子5人)」保守——只删 CT 名空间的行，
//   手工/演示建的用户绝不误删。
import type { ClientConfig } from "pg";
import { Client } from "pg";

// uniqueName 用户名前缀全集：ct-dn/ct-dup/ct-ghost/ct-nopwd/ct-relink/
// ct-search/ct-u2 全落 `ct-` 前缀（uniqueName 以 `-` 拼接）；tenantKey
// `ct-…` 不受影响（只扫 sys_user.username / sys_user.email）。
const USERNAME_RE = "^(ct-|contract-test-user-|invite-|pw-short-user-|shape-user-)";
const EMAIL_RE = "@(contract-test|x)\\.io$";

/** CT 探针 sys_user 行判定（纯函数，单测钉面 tests/unit/cleanup-user-rows.unit.test.ts）。 */
export function isCtProbeUser(
  username: string | null | undefined,
  email: string | null | undefined,
): boolean {
  if (typeof username === "string" && new RegExp(USERNAME_RE).test(username))
    return true;
  if (typeof email === "string" && new RegExp(EMAIL_RE).test(email))
    return true;
  return false;
}

export interface CleanupUserRowsResult {
  memberRoles: number;
  members: number;
  refreshTokens: number;
  accessTokens: number;
  codes: number;
  users: number;
}

/**
 * 直连 PG 清 CT 探针 sys_user 行及其子行。连接失败/查询失败直接抛
 * （fail-fast：清场静默空转 = 漏账复发无人知）；库干净时全部 0 行 no-op。
 */
export async function cleanupProbeSysUsers(
  config: ClientConfig | string,
): Promise<CleanupUserRowsResult> {
  const client = new Client(config);
  await client.connect();
  try {
    await client.query("BEGIN");
    // 子行按 FK 依赖序删；全部以同一探针行集合为锚（子查询），无中间物化
    const counts: CleanupUserRowsResult = {
      memberRoles: 0,
      members: 0,
      refreshTokens: 0,
      accessTokens: 0,
      codes: 0,
      users: 0,
    };
    counts.memberRoles = (
      await client.query(
        `DELETE FROM tenant_member_role
         WHERE member_id IN (
           SELECT id FROM tenant_member
           WHERE user_id IN (
             SELECT id FROM sys_user
             WHERE username ~ $1 OR email ~ $2))`,
        [USERNAME_RE, EMAIL_RE],
      )
    ).rowCount ?? 0;
    counts.members = (
      await client.query(
        `DELETE FROM tenant_member
         WHERE user_id IN (
           SELECT id FROM sys_user WHERE username ~ $1 OR email ~ $2)`,
        [USERNAME_RE, EMAIL_RE],
      )
    ).rowCount ?? 0;
    counts.refreshTokens = (
      await client.query(
        `DELETE FROM oauth_refresh_token
         WHERE user_id IN (
           SELECT id FROM sys_user WHERE username ~ $1 OR email ~ $2)`,
        [USERNAME_RE, EMAIL_RE],
      )
    ).rowCount ?? 0;
    counts.accessTokens = (
      await client.query(
        `DELETE FROM oauth_access_token
         WHERE user_id IN (
           SELECT id FROM sys_user WHERE username ~ $1 OR email ~ $2)`,
        [USERNAME_RE, EMAIL_RE],
      )
    ).rowCount ?? 0;
    counts.codes = (
      await client.query(
        `DELETE FROM oauth_code
         WHERE user_id IN (
           SELECT id FROM sys_user WHERE username ~ $1 OR email ~ $2)`,
        [USERNAME_RE, EMAIL_RE],
      )
    ).rowCount ?? 0;
    counts.users = (
      await client.query(
        `DELETE FROM sys_user WHERE username ~ $1 OR email ~ $2`,
        [USERNAME_RE, EMAIL_RE],
      )
    ).rowCount ?? 0;
    await client.query("COMMIT");
    return counts;
  } catch (cause) {
    await client.query("ROLLBACK").catch(() => {});
    throw cause;
  } finally {
    await client.end();
  }
}
