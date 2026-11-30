# 私人真人對戰容量與部署選擇

## 執行邊界

正式測試主機限制 128 條 WebSocket、16 個同時進行的身分驗證、每個帳號最多四條連線。每條連線的訊息上限為 4 KiB，突發 24 則、每秒補充 6 則。慢速收端待傳資料超過 256 KiB 時中止連線；驗證逾時 8 秒。達主機上限時直接拒絕，前端指數退避並加入抖動。沒有要求使用者持續連線的無界等候佇列。

私人及山峰對局共用本機統一 PostgreSQL。每手於交易內驗證、結算並持久化。私人房共用一個截止排程，每批處理最多 64 局。前端以伺服器截止時間顯示倒數，新局每手 30 秒。私人房累計 10,000 間時停止開房。舊 SQLite 的 256 MiB 保護僅適用於歷史工具。主機以 loopback 啟動，須具備有效的切換標記與通過驗證的 PostgreSQL 連線。

身分簽章驗證交由固定東京專案的 Auth API；另外檢查 issuer、authenticated audience 與角色、有效期限、subject 與官方回傳 ID、Google identity 和已建角的 profile。這些檢查共同通過才能入座。Supabase 存取權杖只在交換身分時進入記憶體。雲端宗門、資源、修士與領地皆無 PvP 寫入路徑。[Supabase Auth user 驗證](https://supabase.com/docs/reference/javascript/auth-getuser)

現行單機與線上新局均使用 `xiangqi-capture-v1`。歷史快照保留原規則版本。

## 免費部署選項

| 選項 | 可行設計與限制 |
| --- | --- |
| Cloudflare Workers Free + SQLite Durable Objects | 每房一個物件，以休眠 WebSocket 與 alarm 處理等待及恢復。單房快照與事件以同一個物件的交易保存；配對及跨房唯一席位需要獨立協調器、可重試預留與補償，無法跨物件使用同一 SQLite 交易。需移植現有 Node 服務及資料，不能直接掛載本機 SQLite。Free 每天 100,000 DO requests、13,000 GB-s、100,000 寫入列、500 萬讀取列，總 SQL 儲存 5 GB。alarm 的設定也計寫入。前置 Worker Free 每天 100,000 次請求、每次 HTTP CPU 10 ms，記憶體 128 MB。超額會拒絕。 |
| Supabase Free | Realtime 200 個同時連線、每秒 100 則訊息；Edge Function 免費 worker 最長 150 秒、CPU 2 秒。可改成每手一次短函式，PostgreSQL 對房間加鎖、持久化版本和事件，再用具房間權限的 Realtime 廣播。要有可恢復的到期排程，無法靠常駐 Edge Function 計時。資料庫 500 MB、傳出 5 GB、閒置專案可能暫停。優點是單庫交易，缺點是與現有登入及地圖共用容量。 |
| Render Free Node | 能執行 Node/WebSocket；每工作區每月 750 免費執行小時。15 分鐘沒有流入流量會休眠，重啟或休眠會丟失本機檔案。免費 Web Service 缺持久磁碟，必須先遷走 SQLite。官方文件列出無付款方式用盡額度時的暫停處置。未驗證本帳戶新服務資格，如要求卡片即停止。 |

官方來源：[Workers 限制](https://developers.cloudflare.com/workers/platform/limits/) · [Durable Objects 計費與硬上限](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Supabase Realtime](https://supabase.com/docs/guides/realtime/limits) · [Edge Functions](https://supabase.com/docs/guides/functions/limits) · [Supabase Free](https://supabase.com/pricing) · [Render Free](https://render.com/docs/free)

小規模私人試玩可優先驗證 Durable Objects 的房間休眠與重啟，但須先在免費帳戶確認免卡資格，且每房受到每日寫入預算約束。即使 2,500 房各每 30 秒走一手，平均每秒也有約 83 手，一天約 720 萬手，已遠超免費寫入預算。建議先限 32 房、64 個席位，預留重連空間，使用量達 85% 停止新配對、95% 停止開房。若日後需要候補，以有期限的有限名額排隊，滿時回傳稍後再試。上述雲端限額管理是部署方案，尚未上線。

## 私人跨裝置規劃（需另行核准）

目前統一庫主機只接受 loopback。若日後核准私人 HTTPS 入口，兩台裝置均須信任其來源，OAuth 只允許該來源的精確 callback。新增外部路由、網域、VPN、憑證信任或防火牆變更須另行核准。localhost 僅代表瀏覽器所在裝置。

## 統一 PostgreSQL 的同步量測

執行 `npm run test:game-db -- --sync-benchmark`，腳本建立獨立叢集與受限遊戲角色。每種組合跑四批，從紅方法修吃遁修、黑方移士到紅方吃掌門。每手核對兩端盤面，第一手後斷線重連並核對截止時間及棋位。下表單位為毫秒。所有百分位採最近秩，小樣本的 P99 接近最大值。

| 同時出手的房間 | 協定 | 手數 | 雙方收到棋盤 P50 / P95 / P99 | 重連 P95 | 連線池取得連線 P95 | 每手 SQL | 行動紀錄查詢 |
|---|---|---:|---|---:|---:|---:|---:|
| 1 | 舊客戶端 | 12 | 5.86 / 49.12 / 49.12 | 6.40 | 0.07 | 11.42 | 24 |
| 1 | board-v1 | 12 | 4.48 / 6.13 / 6.13 | 3.93 | 0.05 | 9.33 | 0 |
| 3 | 舊客戶端 | 36 | 7.26 / 53.51 / 62.00 | 12.22 | 0.05 | 11.11 | 72 |
| 3 | board-v1 | 36 | 4.88 / 7.28 / 13.47 | 4.39 | 0.02 | 9.22 | 0 |

每手 SQL 包括雙方讀取、交易及期間執行的排程查詢。各組量得連線池同時排隊最高 1。短局單端快照中位數由 3,543 降至 3,237 bytes。調整讀取名額喚醒方式前，同一 board-v1 三房場景量得 P95 1,263.05 ms、P99 1,265.06 ms。兩次量測均使用三個同步讀取名額。這是單機 loopback 的短局測試，未量測外網、長局及千人 PostgreSQL 容量。

## 歷史 SQLite 負載測試

`node tools/backend/test-pvp.mjs` 逐級開啟 10 至 5,000 條 loopback WebSocket。`node tools/backend/pvp-soak.mjs 5000` 在獨立的 Node 伺服器程序執行同批出手、抽樣重連與連續五次真實截止。`node tools/backend/pvp-soak.mjs 100 --campaign` 每五秒提交一手，完整走完 30 回合。所有測試均自建 loopback 服務、測試身分及暫存資料庫。只有測試服務提高連線上限。每批建連線前要求至少 700 MiB 可用 RAM。寫入交易時間包含規則計算、SQL 及提交；鎖取得時間包含 BEGIN IMMEDIATE 呼叫成本。CPU 以伺服器單核心 100% 計，RSS 每五秒取樣。端到端延遲涵蓋前端請求快照和收取結果。避免由單次 RSS 上升推斷記憶體洩漏。

## 雙程序量測

Windows、Node 24、同機 loopback、磁碟 SQLite。5,000 連線、2,500 房由客戶端一次送出各房第一手，五輪真實截止後雙端均為同一終局；750 次重連，錯誤與重複事件各 0。從首輪起算 152 秒，首輪吞吐 867 房/秒。端到端 P50/P95/P99 為 2508/2814/2846 ms。伺服器事件迴圈 16.65/17.81/27.13 ms，BEGIN IMMEDIATE 0.01/0.03/0.05 ms，取得鎖後的寫入交易 0.60/2.33/5.73 ms。CPU 平均為單核心 10%，RSS 取樣 81 → 175（峰值）→ 115 MiB，181,757 次 prepared statement 呼叫。只有一條資料庫連線，鎖取得時間沒有反映多寫者競爭。平均 CPU 含等候 30 秒，無法代表同批出手的瞬時 CPU。關局後仍在線的 sockets 會占用記憶體。

低負載對照為 10 條連線及 5 房，150 秒、3 次重連，首輪 150 房/秒，端到端 9.91/10.63/10.63 ms，事件迴圈 P99 19.37 ms，RSS 最高 81 MiB。分批建立的 5,000 連線短測另得 P95/P99 44.2/47.9 ms。兩種輸入節奏的延遲差距支持優先量測同步寫入、序列化及事件迴圈積壓。尚未分離各項對尖峰延遲的貢獻。桌面背景工作未停用，測試不代表外網或正式服務承載能力。

100 連線的持續操作場景歷時 300 秒。50 房各完成 60 手合法行動、30 回合裁決，15 次重連，雙端結果一致，錯誤及重複事件各 0。首輪 P50/P95/P99 為 61.08/66.42/66.98 ms，首輪 600 房/秒。伺服器平均 CPU 為單核心 1%，事件迴圈 P99 21.41 ms，交易 P99 3.10 ms，BEGIN IMMEDIATE P99 0.09 ms。RSS 起始 81 MiB，最低 72，結束與取樣峰值 85。尚無數小時或隔夜量測。

另以 10 條連線、5 房實際重啟伺服器程序兩次。行動後重啟保留相同的截止時間及快照；五次真實截止後再重啟，兩端均恢復相同的已結束狀態與序號。重現方式為 node tools/backend/pvp-soak.mjs 10 --restart。

本輪實機 Chrome 與 Edge 都在世界地圖顯示訪客，名錄依序顯示 1、0、0、1、0。尚待本人完成兩次 Google 登入，雙真人對局、重新登入後續局與實體雙裝置未簽收。隔離 PostgreSQL 回歸另驗證 5,000 人各宗 1,000 人、100/100 併發交易及主峰保護；東京環境的部署及真人補分配沿用已保存的部署紀錄。
