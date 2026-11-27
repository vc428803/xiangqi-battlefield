# 開發進度

## Phase 02 棋盤與兵種資料

已實作 90 個交叉點、紅黑九宮、河界、雙向座標轉換與 32 顆棋子的七兵種開局。場景支援選取、切換、取消、座標顯示與鏡頭重設。資料與外觀可獨立替換。移動、吃子、戰鬥、回合與勝負判定尚未實作。

## Phase 01 專案初始化

狀態為已完成。專案負責人已完成人工瀏覽器驗收。

- 建立 React、TypeScript strict 與 Vite 開發環境，以 npm lockfile 固定依賴。
- 以 Three.js、React Three Fiber 與 Drei 呈現 3D 戰場原型，支援鏡頭旋轉、縮放與棋子選取。
- 以 Zustand 管理選取狀態，並建立 ESLint、Vitest 與正式版建置檢查。
