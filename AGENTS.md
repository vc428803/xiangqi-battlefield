# Xiangqi Battlefield 開發規範

本文件適用於整個 repository。所有開發代理與貢獻者都必須遵守。

## 安全規範

- 所有檔案修改僅限目前專案目錄。
- 不得操作其他本地專案。
- 不得讀取其他專案的設定檔、憑證或環境變數。
- 不得修改全域系統設定。
- 不得自行提升權限。
- 不得自行安裝全域套件。
- 只可操作明確指定的 Dao Battlefield 資料環境。預設在專案專用測試環境開發與驗收，禁止連接其他資料庫或擴大資料庫權限。
- 正式資料庫結構變更、Migration、Seeder 及破壞性 DDL 須事先取得該次操作的明確核准。禁止正式環境 db reset、寫入測試資料或自行刪除正式玩家資料。
- 金鑰與連線密碼不可提交 Git、放進前端、截圖或日誌。
- 不得自行 `git push`、force push 或修改遠端 Repository。
- Git commit 及 push 必須取得使用者明確同意。

## 技術規範

- 使用 React、TypeScript、Vite、Three.js、React Three Fiber、React Three Drei 與 Zustand。
- TypeScript 必須維持 Strict Mode；不得以 `any` 或關閉型別檢查規避問題。
- 保留並更新 `package-lock.json`，不可任意切換套件管理工具。
- 新增功能時應補上與風險相稱的 Vitest 測試。
- 提交前應執行 `npm run lint`、`npm test` 與 `npm run build`。
- 優先建立小型、職責單一且可重用的元件與模組。

## 產品範圍

- 目前遊戲規則尚未定案，不得自行實作或假定完整棋規、戰鬥公式、技能、AI 或多人連線協議。
- 新機制須先以型別、介面或最小可替換原型隔離，避免過早鎖定長期設計。
- 介面與場景需兼顧桌面及行動裝置，但 Phase 01 以可維護的專案基礎為優先。

## Git 規範

- 不得覆寫或移除使用者既有且與目前任務無關的變更。
- 未經要求不得建立 commit、tag、branch 或 pull request。
- 禁止使用破壞性歷史操作，例如 `git reset --hard` 或 force push。

