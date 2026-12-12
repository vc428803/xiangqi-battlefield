# Cloudflare Pages Free 部署準備

## 訪客試玩版

`npm run build:guest` 產生可預覽的 `dist` 靜態檔案。訪客可遊覽台灣 3D 地圖、搜尋山峰、進入單機演武及查看演武殿。這個模式不匯入本機 `VITE_*` 設定，停用帳號服務，私人房間、資源戰、抽寶及拍賣也不開放。確認訪客版功能及資產署名後，只在取得該次公開授權時上傳 `dist`。真人對戰另需 HTTPS、WebSocket 後端、獨立 PostgreSQL 及白名單驗收。

## 登入版部署準備

核准公開網站後，才把專案連到 Pages Free。選 Vite、專案根目錄、Node 24、npm ci、建置命令 npm run build、輸出 dist，使用免費 pages.dev HTTPS 網址。先建立隔離預覽，再分別設定正式和預覽環境的兩個公開 Vite 變數。不得上傳整個工作目錄。

public/_redirects 將 /auth/callback 內部改寫至 /index.html；地圖首頁及 /#battle 使用同一個 SPA。回呼保留查詢直到 SDK 交換 PKCE code。public/_headers 將回呼設 no-store、no-referrer，帶內容雜湊的 /assets/ 允許 immutable 快取。固定檔名的地圖、圖集、GLB 使用平台預設重新驗證。建置後 check-build.mjs 核查數量、單檔大小、額外 HTML、測試入口及常見金鑰格式，任何命中都讓建置失敗。這項掃描不能證明任意字串都不是秘密。

本機 production preview 已實測首頁、直接進入 callback、重新整理與演練。部署後仍須以公開 HTTPS 實測回跳、瀏覽器信任鏈、回應標頭及不同環境隔離。Free 上限與用量見容量文件。[Cloudflare Pages](https://developers.cloudflare.com/pages/) · [限制](https://developers.cloudflare.com/pages/platform/limits/)

## 雲端私人真人對戰

邀請驗收可使用獨立 Render Free 單一 Node 24 Web Service 與全新 Supabase Free 專案。Node 服務從同一個 HTTPS 來源提供前端、私人戰績及 WebSocket。PostgreSQL 保存棋局，主機休眠後恢復原局。Render Free 閒置會休眠，首次喚醒可能需要約一分鐘。正式資源戰、世界輪迴與拍賣維持隔離，原東京開發專案也不作為新主機的目標。[Render Free](https://render.com/docs/free) · [WebSockets](https://render.com/docs/websocket)

1. 在取得建庫及 Migration 核准後核對全新 Supabase 專案名稱、ref 及 Free 方案。依序套用現有 `supabase/migrations`，保持新使用者註冊和資源戰關閉。在同一資料庫 SQL 工作階段以 `set dao.release_project = '<new-ref>';` 標記目標，再執行 `tools/backend/cloud-private-runtime.sql`。腳本拒絕既有玩家資料、開放報名及本機驗收叢集。
2. 在新專案設定 Google OAuth、精確回跳 URL、停用 Email／密碼及匿名登入。在獨立專案維護 `dao_game.cloud_invited_emails`，啟用 `public.dao_cloud_invited_signup(jsonb)` 的 Before User Created Hook，再開啟受邀 Google 帳號註冊。先驗證未受邀帳號會遭拒絕。伺服器另以已驗證的 Google 身分和邀請名單決定入座資格。[Supabase Auth Hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook)
3. 以官方維護連線為 `dao_cloud_runtime` 設定獨立密碼，使用驗證 TLS 的 Supabase session pooler，連線角色必須為 `dao_cloud_runtime.<new-ref>`。將不帶查詢參數的連線字串放在主機端 `DAO_CLOUD_DATABASE_URL`。需要指定官方資料庫 CA 時，使用 `DAO_CLOUD_DATABASE_CA`。前端只設定新專案的 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_PUBLISHABLE_KEY`。
4. 取得私人 Repo 提交與推送授權後，Render 只連結該 Repo。使用 `npm ci --include=dev && npm run build:cloud` 建置及 `npm run start:cloud` 啟動，健康檢查路徑為 `/healthz`。選單一 Free instance 與手動部署，確認免卡且已有 `RENDER_EXTERNAL_URL` 的 HTTPS 網址。用兩名受邀帳號驗收真實 Google 登入、跨裝置下棋、斷線恢復與 PostgreSQL 戰績，再對外分享。

本機 `node tools/backend/test-cloud-private.mjs` 使用新建的獨立 PostgreSQL 叢集及合成測試身分驗證開房、交替落子、30 秒權威計時、重啟續局、戰績與私人對決零獎勵。雲端 OAuth 與真實玩家操作須另外驗收。

## 山峰候戰更新

山峰報名狀態由後端確認。報名回應遺失時會先補查，確認只有自己候戰才自動開電腦局。若報名仍未確認，可手動下電腦局。公開版電腦局為練習，保留真人報名並顯示入席通知。

公開站建置與啟動不套用 SQL。一分鐘封池由 `202612120001_one_minute_peak_draws.sql` 開啟，須另獲核准並核對專用試玩資料庫。切換前須等現有報名池處理完成。部署後核對 Render 的 Commit，並用 `/peak-api/status/osm-625245738` 的 `serverTime` 和 `nextDraw` 驗證實際運作的封池時間。
