// M96.F02 四方比对逻辑的单元覆盖 + M96.F03 目标声明。不需要后端在跑。
// 2026-12-15（REQ-2026-046）：比对基准钉死 nextjs——oracle 按名选择，不再随声明序漂移。
import { describe, expect, it } from "vitest";

import { type Probe, compareAll, compareBodies, compareStatuses } from "../src/compare.js";
import {
  type Target,
  TARGETS,
  TargetError,
  needsIdDrop,
  selectedTargets,
} from "../src/targets.js";

const REAL = [TARGETS.aspnetcore, TARGETS.springboot];
// 内存 fixture 目标（msw 退役后无真实实例，用字面量驱动 needsIdDrop 机器）。
const MEM_TARGET: Target = { name: "mem", baseUrl: "http://localhost:5999", inMemory: true };

function probe(target: string, status: number, body: unknown): Probe {
  return { target, status, body };
}

describe("M96.F02.I01 status 全等", () => {
  it("状态码一致时无分歧", () => {
    const probes = [probe("nextjs", 200, []), probe("aspnetcore", 200, [])];
    expect(compareStatuses(probes)).toEqual([]);
  });

  it("状态码分叉时点名是哪个后端", () => {
    // springboot 缺 M08 菜单这类缺口就会长这样：一个 200 一个 404。
    const probes = [probe("nextjs", 200, []), probe("springboot", 404, {})];
    const out = compareStatuses(probes);
    expect(out).toHaveLength(1);
    expect(out[0].target).toBe("springboot");
    expect(out[0].detail).toContain("404");
  });

  it("单个目标不比对", () => {
    expect(compareStatuses([probe("nextjs", 200, [])])).toEqual([]);
  });
});

describe("M96.F02.I02 normalize 后 body 全等", () => {
  it("只有字段顺序/日期格式不同 → 不算分歧", () => {
    const probes = [
      probe("nextjs", 200, [{ status: "active", joinedAt: "2026-08-29T10:00:00Z" }]),
      probe("aspnetcore", 200, [{ joinedAt: "2026-08-29T10:00:00+00:00", status: "active" }]),
    ];
    expect(compareBodies(probes, REAL)).toEqual([]);
  });

  it("字段值真不同 → 报分歧并指出第一处", () => {
    const probes = [
      probe("nextjs", 200, [{ status: "active" }]),
      probe("aspnetcore", 200, [{ status: "suspended" }]),
    ];
    const out = compareBodies(probes, REAL);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe("body");
    expect(out[0].detail).toContain("分叉");
  });

  it("含内存 fixture 时剔 ID —— 它不共库（needsIdDrop 机器，msw 退役后由字面量驱动）", () => {
    // 2026-12-15（REQ-2026-046）：基准钉死 nextjs——probe 集补 nextjs 基准位，断言不变。
    const probes = [
      probe("nextjs", 200, [{ id: "baseline-id", status: "active" }]),
      probe("mem", 200, [{ id: "0000-user-alice", status: "active" }]),
      probe("aspnetcore", 200, [{ id: "3f8a1c22-0f1e-4b7a-9c31-1d2e3f4a5b6c", status: "active" }]),
    ];
    expect(compareBodies(probes, [TARGETS.nextjs, MEM_TARGET, TARGETS.aspnetcore])).toEqual([]);
  });

  it("只比两个真后端时 ID 参与比对 —— 共库就该相等", () => {
    // 2026-12-15（REQ-2026-046）：基准钉死 nextjs——probe 集补 nextjs 基准位，
    // 断言不变（springboot id 与基准分叉 → 1 divergence）。
    const probes = [
      probe("nextjs", 200, [{ id: "aaa", status: "active" }]),
      probe("aspnetcore", 200, [{ id: "aaa", status: "active" }]),
      probe("springboot", 200, [{ id: "bbb", status: "active" }]),
    ];
    expect(compareBodies(probes, REAL)).toHaveLength(1);
  });
});

describe("M96.F02 比对基准钉死 nextjs（2026-12-15 人裁，REQ-2026-046）", () => {
  it("oracle 钉死 nextjs：nextjs 不在声明序首位时基准不变", () => {
    const probes = [
      probe("aspnetcore", 500, [{ status: "suspended" }]),
      probe("nextjs", 200, [{ status: "active" }]),
    ];
    // compareStatuses：报 aspnetcore vs nextjs（500 ≠ 200），不把 nextjs 当被比对象。
    const statusOut = compareStatuses(probes);
    expect(statusOut).toHaveLength(1);
    expect(statusOut[0].target).toBe("aspnetcore");
    expect(statusOut[0].detail).toContain("nextjs 的 200");
    // compareBodies：同基准，body 不同报 aspnetcore。
    const bodyOut = compareBodies(probes, REAL);
    expect(bodyOut).toHaveLength(1);
    expect(bodyOut[0].target).toBe("aspnetcore");
    expect(bodyOut[0].detail).toContain("分叉");
  });

  it("probes 缺 nextjs → 抛错且消息含「基准 nextjs 缺失」（throw 优先于 length<2 早退）", () => {
    const aspProbe = probe("aspnetcore", 200, []);
    expect(() => compareStatuses([aspProbe])).toThrow(/基准 nextjs 缺失/);
    expect(() => compareBodies([aspProbe], REAL)).toThrow(/基准 nextjs 缺失/);
  });

  it("单 probe 且是 nextjs → 基准在，早退仍返回空（既有语义不变）", () => {
    expect(compareStatuses([probe("nextjs", 200, [])])).toEqual([]);
    expect(compareBodies([probe("nextjs", 200, [])], REAL)).toEqual([]);
  });

  it("selectedTargets 声明缺基准 nextjs → 抛错（readEnv 注入，2026-12-15 人裁）", () => {
    expect(() => selectedTargets(undefined, () => "aspnetcore,springboot")).toThrow(
      /基准 nextjs 缺失/,
    );
    // 既有语义不变：含 nextjs 的声明照常通过（unit 模式 env 未设 → [] 的用例见上）。
    expect(selectedTargets(undefined, () => "aspnetcore,nextjs").map((t) => t.name)).toEqual([
      "aspnetcore",
      "nextjs",
    ]);
  });
});

describe("M96.F03.I01 目标端口声明", () => {
  it("九个目标端口与 conventions §6 一致（saas=5100 段；X07=fastapi 5107；X13=go 5111；X09=kotlin 5109；X10=laravel 5110；X17=django 5113，REQ-2026-046）", () => {
    expect(Object.keys(TARGETS).sort()).toEqual([
      "aspnetcore",
      "django",
      "fastapi",
      "go",
      "kotlin",
      "laravel",
      "nextjs",
      "rails",
      "springboot",
    ]);
    expect(TARGETS.nextjs.baseUrl).toContain(":5101");
    expect(TARGETS.aspnetcore.baseUrl).toContain(":5104");
    expect(TARGETS.springboot.baseUrl).toContain(":5105");
    expect(TARGETS.rails.baseUrl).toContain(":5106");
    expect(TARGETS.fastapi.baseUrl).toContain(":5107");
    expect(TARGETS.go.baseUrl).toContain(":5111");
    expect(TARGETS.kotlin.baseUrl).toContain(":5109");
    expect(TARGETS.laravel.baseUrl).toContain(":5110");
    expect(TARGETS.django.baseUrl).toContain(":5113");
  });

  it("内存 fixture 目标触发剔 ID；三个真后端不剔", () => {
    expect(needsIdDrop([MEM_TARGET])).toBe(true);
    expect(needsIdDrop(REAL)).toBe(false);
  });
});

describe("M96.F03.I02 声明即必须可达", () => {
  // 「未声明目标时返回空」原本 it.skipIf(!!CONTRACT_TARGETS) 隔离 —— live 档恒 skip，
  // 撞 require_live 的 skip=0 硬门（5.54 EXIT=2 根因之一）。Task 5.85 可测性重构：
  // selectedTargets 增加注入点，用替身 env 读取函数显式模拟「未声明」，live 照跑；
  // 真实 env 默认参路径（selectedTargets(undefined) 读 process.env）的 unit 档覆盖
  // 在 tests/unit/compare-env.unit.test.ts。
  it("未声明目标时返回空 —— 注入空 env 读取，live 也能跑", () => {
    expect(selectedTargets("", () => undefined)).toEqual([]);
    expect(selectedTargets(undefined, () => undefined)).toEqual([]);
  });

  it("声明了认识的目标就返回它们", () => {
    expect(selectedTargets("nextjs,springboot").map((t) => t.name)).toEqual(["nextjs", "springboot"]);
  });

  it("声明了不认识的名字 → 抛错，不静默忽略", () => {
    expect(() => selectedTargets("nextjs,typo")).toThrow(TargetError);
  });

  // 2026-12-15（REQ-2026-046 baseline CI 前置批）：kotlin/laravel/django 注册后
  // selectedTargets 可解析（readEnv 注入惯例；声明必须含基准 nextjs——Task 2 fail-fast）。
  it("kotlin 注册后 selectedTargets 可解析（REQ-2026-046）", () => {
    const out = selectedTargets(undefined, () => "nextjs,kotlin");
    expect(out.map((t) => t.name)).toEqual(["nextjs", "kotlin"]);
    expect(out[1].baseUrl).toBe("http://localhost:5109");
    expect(out[1].inMemory).toBe(false);
  });

  it("laravel 注册后 selectedTargets 可解析（REQ-2026-046）", () => {
    const out = selectedTargets(undefined, () => "nextjs,laravel");
    expect(out.map((t) => t.name)).toEqual(["nextjs", "laravel"]);
    expect(out[1].baseUrl).toBe("http://localhost:5110");
    expect(out[1].inMemory).toBe(false);
  });

  it("django 注册后 selectedTargets 可解析（REQ-2026-046）", () => {
    const out = selectedTargets(undefined, () => "nextjs,django");
    expect(out.map((t) => t.name)).toEqual(["nextjs", "django"]);
    expect(out[1].baseUrl).toBe("http://localhost:5113");
    expect(out[1].inMemory).toBe(false);
  });
});

describe("M96.F02 compareAll 汇总", () => {
  it("status 与 body 的分歧都收进来", () => {
    const probes = [probe("nextjs", 200, [{ a: 1 }]), probe("springboot", 500, { code: "BOOM" })];
    expect(compareAll(probes, REAL).length).toBeGreaterThanOrEqual(2);
  });
});
