# SaaS 多租戶多應用身份平臺契約一致性驗證倉

[English](README.md) | [简体中文](README.zh-CN.md) | 繁體中文 | [日本語](README.ja.md)

SaaS 多租戶多應用身份平臺契約一致性驗證倉（`saas-identity-platform-contract-test`）——一句話系統定位（待補）。

本倉為《（書稿資訊待補）》案例（待補）的可執行配套工程，是書稿程式碼塊的 **source of truth**。

## 快速開始

```bash
# 前置：node + npm（依赖一律走 npmmirror）
npm install --registry=https://registry.npmmirror.com                    # 安装依赖
node scripts/check_ssot_coverage.mjs    # L2 SSOT 覆盖检查
npx --no tsc --noEmit                   # L3 类型
npx --no vitest run                     # L4 契约测试
```

## 功能特性

按特性分點描述核心功能（見 `docs/functions/function-tree.md`）。

## 技術棧

| 技術 | 版本 |
| :--- | :--- |
| vitest / TypeScript | 版本見 package.json（釘版） |

> 依賴版本與 `version-lock.json` 的 `version_lock` 一致，不引入 lock 外的庫。

## 配套書籍及章節對映

| 章 | 主題 | 對應原始檔 |
| :--- | :--- | :--- |
| （待補） | | |

## 快速連結

- [CLAUDE.md](CLAUDE.md) — 開發約定與編碼規範
- 系統架構.md（docs/ARCHITECTURE.md 尚未建立） — 結構 / 邊界 / 資料流 / 決策
- [功能規格.md](docs/functions/function-tree.md) — 功能名稱、描述與驗收標準
- 未來開發計劃（PLAN.md 尚未建立） — 待辦與迭代方向
- 更新日誌（CHANGELOG.md 尚未建立） — 版本變更記錄
