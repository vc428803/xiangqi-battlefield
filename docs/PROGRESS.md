# 開發進度

## Phase 05.4 地形戰略與據點爭奪

基準 `55cae87bd277bb66b7beeaf03915e8a9dfcb20f0`。正式 32 子開局連續三輪實操，紅兵自 (0,6) 經 (0,5)、(1,5) 渡至 (1,4)，黑卒自 (8,3) 經 (8,4)、(7,4) 渡至 (7,5)。雙方積分依序為 0:0、1:1、2:2。

獨立 `fixtures/terrain.html` 驗證第 8 欄非橋渡河在兩種地圖皆遭拒。紅車在高地受號令，預估與實際傷害皆為 55。另一紅車跨河攻擊森林黑車，傷害為 15。首輪西橋爭奪、東橋紅控；次輪黑卒陣亡後西橋轉紅，東橋紅馬合法衝鋒至 (6,3)，原據點轉為中立。重新開局回到 32 子、雙橋中立、0:0。Console Error 0，WebGL 取樣錯誤碼 0。測試盤不在正式建置入口。

Windows x64、Chromium 158、WebGL 2、1280 × 720、DPR 1、Vite 開發模式、32 個立體兵種與陰影。開啟地形色塊、橋頭標記與兩面旗的靜止樣本 60 FPS、214 calls、43,784 triangles。與 05.3 相比多 5 calls、74 triangles。同輪雙方號令、紅相踐踏與兩兵移動，124 幀／2.133 秒，58.1 FPS（17.2 ms），峰值 217 calls、44,008 triangles。非壓力測試。另有獨立小盤在重開前後觀察到的 8.7 FPS 區間，不用於正式 32 子比較。

Vitest 共 52 項，含原有 45 項。原本可從任意欄渡河的車炮、馬與衝鋒案例移到橋軸，兵卒岸邊橫移更新為合法；集火與追擊案例移到平地及同岸，以維持原本檢查的傷害與射程。新測試涵蓋地形攻防與技能、預估保密、橋位與最終盤面計分。正式 build 有 chunk 大小提示，Vitest 有 Three.js CommonJS 棄用提示。

瀏覽器實景：[地形](phase054-terrain.jpg)、[橋梁爭奪](phase054-contested.jpg)、[控制權變更與積分](phase054-control.jpg)。

## Phase 05.3 兵種專屬技能

基準 `780be73b282fdc2f19c1f7212c3efda773881430`。七技能已接入同一作戰指令額度、部署交接、快照結算與動畫鎖定。

瀏覽器以正常 32 子開局部署三軍號令、列陣防守、重裝踐踏。獨立測試盤第一回合雙方互轟並守護，受號令增益的紅炮對黑砲造成 40、對黑士濺射 5，黑砲對受守護紅炮造成 30。第二回合破陣造成 35、衝鋒命中造成 25、踐踏擊倒剩 5 HP 的黑卒。第三回合紅馬衝鋒與黑馬移動爭用 (3,3)，雙方碰撞取消。點擊陣亡格無法選取。第四回合紅帥再次成功使用號令。換圖並切換棋型後，第二回合紅帥仍有 145/150 HP，技能按鈕顯示冷卻 2。

Windows x64、Chromium 158、WebGL 2、1280 × 720、DPR 1、本機 Vite、Battlefield、32 個立體模型、陰影開啟。靜止穩定樣本 60 FPS（16.7 ms），209 calls、43,710 triangles。三道技能同輪結算取樣 最終版本 127 幀／2.132 秒，約 59.6 FPS（16.8 ms），峰值 212 calls、44,018 triangles。Console Error 0，WebGL 取樣錯誤碼 0。Lint、45 項 Vitest 與 production build 通過。建置有 chunk 大小提示，Vitest 有 Three.js CommonJS 載入棄用提示。這是單機樣本，沒有量測每種技能組合的最差情形。

實際瀏覽器畫面：[技能部署](phase053-planning.jpg)、[同步結算](phase053-resolution.jpg)。

## Phase 05.2 同步戰鬥

開工基準 4529393828cd2d30a9e2decb5f9df34456a2a854。獨立四子 fixture 連續三回合實操：黑車移出紅車射程閃避；次輪沿另一紅車攻擊線移動仍中 25 傷害（75 → 50）；末輪紅炮、紅車分別造成 30、25，黑車陣亡但同時造成 25，紅車剩 115/140。換圖及棋型後核對黑車仍為 50/140。集火與陣亡截圖位於 phase052-orders.jpg、phase052-impact.jpg、phase052-fallen.jpg。

Windows x64、Chromium 158、WebGL 2、1280 × 720、DPR 1、Vite 開發模式、沙盤與陰影。正式 32 子靜止取樣 57.3 FPS、209 calls、43,710 triangles，相較 Phase 04 多 32 calls、64 triangles。四子集火結算 125 幀／2.116 秒（約 59.1 FPS），此數字包含移動及攻擊呈現區間。最終驗收 Console Error 0，WebGL 取樣錯誤碼 0。

## Phase 05.1 同步作戰指令

已完成本機雙人部署、交接、同步結算、移動動畫、下一回合與確認重新開局。Chromium 158 實際連續完成三回合：第一回合雙方兵卒各前進一步，第二回合雙炮爭奪 (1, 4) 全部取消，第三回合雙方零指令待命。第一回合部署後切換地圖與棋型，棋位與指令保留；黑方接手時只有黑方計數。Console Error 0，WebGL 取樣錯誤碼 0。

實景：[部署](phase051-planning.jpg)、[同步結算](phase051-resolution.jpg)、[下一回合](phase051-next.jpg)。

## Phase 04 戰爭沙盤

完成雙地圖、草地與石板路、分層底座、下切河槽、動態水面、雙橋、林丘、河岸石及陣營城防。瀏覽器驗證紅帥（4, 9）在兩圖往返後維持選取，另操作棋型、座標顯示、展示頁、鏡頭旋轉縮放與重設。地形目前僅供顯示。

Windows x64 / Chromium 158 / WebGL 2 / DPR 1，Vite 開發模式、預設視角、32 顆立體棋子、陰影開啟。以 ?profile 的約三秒區間量測。390 × 840 為 59.7–60 FPS、177 calls、43,646 triangles。1440 × 900 調整視窗後首個區間 55.9 FPS，穩定區間 60 FPS，177 calls、43,646 triangles。Console Error 0，取樣 WebGL Error 0。PCF 陰影回退警告已消除；Clock 棄用訊息來自 R3F store 的 new THREE.Clock()，保留現有相依版本。

實景截圖：[全景](phase04-battlefield.jpg)、[河橋](phase04-river.jpg)、[紅方城防](phase04-fort.jpg)。

## Phase 03 立體兵種

補充驗收已完成。瀏覽器逐一切換兩個陣營各七種展示選項，並驗證正式棋盤可在傳統與立體外觀間往返。

效能取樣使用 Windows x64、內建 Chromium 158、WebGL 2、390 × 840 繪圖緩衝區、DPR 1、本機 Vite 開發模式、陰影開啟。預設視角下，32 顆立體棋子靜止、無選取，暖機一秒後連續三個約三秒區間平均皆為 60 FPS。各區間末幀的 renderer.info.render 為 158 draw calls、25,022 triangles。取樣時 WebGL getError() 皆為 0，瀏覽器驗收期間 Console Error 為 0；有 Clock 棄用及陰影模式回退兩項 Three.js 警告。開發時可在首頁網址加上 ?profile 重測。

32 顆棋子依兵種呈現將軍、持盾護衛、戰象、旗車、騎兵、輪式火炮及持矛步兵。模型使用陣營配色、低矮底座與中文字牌，沿用既有棋盤定位與選取互動。

## Phase 02 棋盤與兵種資料

已實作 90 個交叉點、紅黑九宮、河界、雙向座標轉換與 32 顆棋子的七兵種開局。場景支援選取、切換、取消、座標顯示與鏡頭重設。資料與外觀可獨立替換。移動、吃子、戰鬥、回合與勝負判定尚未實作。

## Phase 01 專案初始化

狀態為已完成。專案負責人已完成人工瀏覽器驗收。

- 建立 React、TypeScript strict 與 Vite 開發環境，以 npm lockfile 固定依賴。
- 以 Three.js、React Three Fiber 與 Drei 呈現 3D 戰場原型，支援鏡頭旋轉、縮放與棋子選取。
- 以 Zustand 管理選取狀態，並建立 ESLint、Vitest 與正式版建置檢查。
