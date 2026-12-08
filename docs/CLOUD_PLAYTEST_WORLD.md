# 公開試玩版的宿主與山峰資源戰

更新範圍限 Render 試玩站與獨立 Supabase 試玩資料庫。東京開發環境維持原有報名設定。試玩站沿用免費服務、Google OAuth、永久玩家 ID、宗門與歷史戰績。

## 啟用方式

1. 取得試玩資料庫變更及名冊匯入核准後，驗證備份可還原。記錄既有玩家 ID、原始姓名、宗門成員及戰績筆數。確認山峰報名仍關閉，並選定 5,000 人的正式名冊。
2. 以獨立試玩資料庫的維護身分設定工作階段的 `dao.release_project`，依序套用 `tools/backend/cloud-world-incarnation.sql`、使用參數化的 `select dao_world.initialize_roster($1::jsonb)` 匯入經確認的名冊，再套用 `tools/backend/cloud-world-peak-participation.sql` 與 `tools/backend/cloud-world-peak-runtime.sql`。準備期間舊前端的手動建角會被資料庫拒絕。既有玩家資料及房間保留。
3. 公開試玩站網址與獨立 Supabase 專案同時匹配時，Render 建置及啟動會載入宿主和山峰功能。可用 `DAO_CLOUD_WORLD=closed` 或 `DAO_CLOUD_PEAK=closed` 進行回退。其他環境預設關閉。山峰功能載入後，正式報名仍由資料庫獨立控制。
4. 實測 Google 登入、自動分配宿主、既有身分與私人房間恢復，以及五座永久山門的報名拒絕。另獲試玩站報名核准後，執行 `tools/backend/cloud-open-peaks.sql`，使用相同山峰的兩個 Google 測試帳號實測報名、抽選、對局、戰績及靈石。

保留既有名稱欄位供歷史紀錄查閱。啟用宿主後，世界地圖與輪迴介面顯示當前宿主的名冊姓名。已分配的宿主在重新登入時保持相同。正式名冊重送須與已建立的角色身分一致。

## 回退

先在已驗證的獨立試玩資料庫把 `dao_peak.policy.enabled` 設為 `false`，停止新報名及抽選。保持山峰主機在線直到已開局的戰鬥結算，再停用山峰環境變數並重新部署。資料庫保留每筆對局與獎勵。

若宿主流程需要回退，先保存切換後的備份並避免新建角。舊版的手動建角權限及私人房間准入條件須在獨立環境驗證後由維護者復原。保留名冊、寄宿紀錄、既有玩家和全部戰果。

## 隔離驗收

`npm run build:cloud` 及 `node tools/backend/test-cloud-private.mjs` 驗證雲端啟動和臨時 PostgreSQL。測試使用合成 Google 身分與名冊，包含私局版本接手、既有玩家及宗門保留、新玩家自動取名、五座宗門山門保護、報名切換、30 秒棋局、一筆靈石獎勵、山峰上限及併發抽選重試。公開試玩站的真人端到端驗收另行記錄。
