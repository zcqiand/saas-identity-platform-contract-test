// ADR-0018: vitest.globalSetup 进程级一次, 不是 setupFiles（每 worker 跑一次浪费）。
// unit 模式（无 CONTRACT_TARGETS）early-return — 不连后端。
//
// 双层兜底: 本钩子 + afterAll runCleanups。
// - globalSetup 防上次跑残留污染
// - registerCleanup 清本次跑（Ctrl+C 中断时也能清当次行）
import { cleanupAllProbeRows } from "../src/cleanup-pg.js";
import { cleanupProbeSysUsers } from "../src/cleanup-user-rows.js";
import { resetLiveExecLog } from "../src/live-floor.js";
import { selectedTargets } from "../src/targets.js";

export async function setup(): Promise<void> {
  // ADR-0040：live/unit 两模式都清 live-exec.jsonl 残留——unit 模式留旧文件，
  // 下次 flush 会把陈旧分组当成本 run 执行面（spec §2 生命周期）。
  resetLiveExecLog();
  if (!process.env.CONTRACT_TARGETS) return;
  await cleanupAllProbeRows();
  // sys_user 漏账根修（2026-12-05 ADR-0057 批尾挂账）：契约无 DELETE sys_user op
  // → member DELETE 断不尽用户行，每轮 live 漏 40+。真后端共库（四靶同库前提）
  // → 全靶一次 DB 直连清场；msw-only 档（inMemory）无库可清，跳过。
  // env fail-fast 无兜底（CLAUDE.md §2）：缺 CONTRACT_CLEANUP_PG_URL 即 throw。
  const realTargets = selectedTargets().filter((t) => !t.inMemory);
  if (realTargets.length > 0) {
    const dsn = process.env.CONTRACT_CLEANUP_PG_URL;
    if (!dsn) {
      throw new Error(
        "[globalSetup] live 档含真后端靶但缺 CONTRACT_CLEANUP_PG_URL（sys_user 探针行清场 DSN）" +
          "——fail-fast 不兜底",
      );
    }
    const counts = await cleanupProbeSysUsers(dsn);
    if (counts.users > 0) {
      console.warn(
        `[globalSetup] 清掉上轮漏账 sys_user ${counts.users} 行` +
          `（member ${counts.members}/member_role ${counts.memberRoles}/` +
          `token ${counts.accessTokens + counts.refreshTokens}/code ${counts.codes}）`,
      );
    }
  }
}