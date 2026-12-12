# 登入與資料存取

瀏覽器只配置 Dao Battlefield 專案 URL 和 sb_publishable_ 公開鍵。OAuth 走 Google → Supabase Auth → 網站 /auth/callback 的 PKCE 流程。Site URL 與回跳白名單須精確設定。登入狀態僅驅動畫面，Data API 提供的 JWT 宣告及 DB auth.uid() 才決定哪些列可讀寫。SDK 需要在瀏覽器持有該玩家自己的 session；第三方分析及錯誤回報不得收集 callback URL 或 SDK session。官方金鑰及 Google client secret 只在供應商後台管理。

| 操作者 | 允許 |
|---|---|
| 訪客 | 公開山峰、領地、宗門公開欄位與彙總人數；單機遊戲 |
| 已登入玩家 | 上述權限，加本人 profile 的讀取、合法欄位建立或更新，以及本人宗門關係讀取 |
| 伺服器 | 後續明確核准的成員、戰鬥及領地交易；本版沒有公開操作端點 |

公開 schema 的七表均啟用 RLS，先撤除 public、anon、authenticated 的既有授權，再依需求開放。帳號 ID 不能更新，角色、領地、戰局、稽核均無客戶端寫入權。sect_directory 刻意以 owner 執行固定的聚合查詢，只輸出公開欄位，避免把成員名單公開。Google 電郵與登入資訊留在 auth schema。

本機 npm run test:db 只建立專案 .local-ai 內的新叢集，使用隨機密碼、loopback 臨時埠與獨立資料目錄。psql 明確指定連線參數；完成後關閉該叢集。測試在真正 PostgreSQL 角色及政策上執行，auth.users/auth.uid() 和請求 JWT 宣告由測試模擬。Hosted Supabase 的 JWT 簽章、PostgREST、Google OAuth、正式備份與公開 HTTPS 尚待測試環境驗收。

## Google OAuth 私人開發測試

東京開發環境使用 External / Testing。Google 名單與資料庫各有兩個核准的測試信箱；實際地址只存於服務端。Email 登入及匿名登入關閉。Supabase 的新使用者開關允許首次 OAuth 登入，建立身分時仍須通過 PostgreSQL 觸發器。

部署至新的專用測試環境時，先關閉註冊，套用 `supabase/dev/google-test-access.sql`，由管理者在同一交易加入經核准的信箱。確認私有資料表已啟用 RLS、客戶端沒有 schema 權限，並執行 `supabase/tests/google-test-access.sql`，才開啟測試註冊。觸發器依 Auth 填寫的 provider 與信箱判斷。這道檢查限制新身分，移除白名單時應另行處置既有身分與 Session。

本次在雲端以回滾交易驗證未核准信箱、錯誤或缺少提供者、缺少信箱均被拒絕；核准 Google 測試身分可建立。此驗證屬資料庫層，真實 OAuth 同意、首次建立修士、再登入與跨帳號操作須另以瀏覽器驗收。

帳號 A 已從本機遊戲經 Google 登入，建立修士後，重新整理與登出再登入皆恢復同一修士；登出後重新整理顯示訪客。以雲端唯讀查詢比對原有 UUID，確認只有一個 Auth 使用者、一筆 Google identity、一筆 profile。Supabase 後台顯示 Email 提供者停用。遊戲登入要求 Google 顯示帳戶選擇器，方便同一裝置切換測試玩家。帳號 B 與雙方真實 Session 的互寫隔離仍待端到端驗收。

東京開發環境已唯讀比對兩名白名單玩家，各有一筆 Google identity 及一筆 profile，且 Auth ID 各自獨立。Chrome 與 Edge 的玩家面板分別顯示與雲端相同的 ID。既有 PostgreSQL 測試在回滾交易內驗證資料列存取政策；雙向真實 Session 的後端讀寫隔離仍待實測。

## 固定宗門權限驗收

Phase 10.1A 兩個真實 Session 各自能讀回本人的 profile。對另一方 ID 的查詢與更新皆為零筆，兩位玩家保留原名及 ID。Phase 10.2 部署後，兩個 Session 嘗試更新對方成員紀錄皆收到 PostgreSQL 權限錯誤 42501。普通玩家只能讀本人的成員紀錄，訪客可查公開宗門名錄與聚合人數。

建立 profile 的觸發器核對 auth.uid()，私有分配函式核對 Google identity。兩個函式固定空 search_path，已撤銷客戶端 EXECUTE。profile 的名稱更新授權已撤銷。山門領地與正式戰局均有資料庫觸發器守護。

## 私人對戰授權

房號提供配對入口，讀取快照及提交行動另查本人席位。身分驗證固定指向東京 Auth，並檢查 token 的 issuer、audience、subject、role、到期時間與 Google identity；已建角才可連線。伺服器自行選色、驗證並計算戰果。對戰程序對宗門、領地及資源沒有寫入介面。連線、握手、訊息與磁碟開房門檻見[容量與部署](PVP_CAPACITY.md)。

### 本機統一資料庫切換後的防護

- 私人房、山峰與戰績 API 共用登入查驗預算。每一服務程序最多同時向上游啟動 16 筆查驗，短時間最多 32 筆，之後每秒補充 10 筆。同一 Token 的並行請求共用進行中的查驗，完成後即移除，下次仍向 Auth 確認。這項限制只計入需要查驗身分的請求。
- WebSocket 交握核對連線主機及瀏覽器來源。房間驗證完成前不處理下一個指令。只有預先列出的遊戲錯誤可以出現在玩家畫面；資料庫及系統例外只回覆一般錯誤。
- 開發伺服器拒絕供應私有美術、工作階段附件、資料庫備份與金鑰檔。Vite 的檔案拒絕規則不保護 `public/`，因此啟動及建置前另外檢查這個目錄的檔案種類及符號連結。請將私人資料放在受保護的目錄。網頁回應亦限制外部頁面嵌入遊戲。[Vite 檔案存取規則](https://vite.dev/config/server-options.html#server-fs-deny)
- 統一資料庫目前的 `dao_peak_local` 也是本機初始化叢集的維護角色。使用此設定的遊戲主機只允許綁定 loopback。允許其他裝置直接連線前，須在本機另配置獨立的低權限遊戲帳號、分開維護憑證，再驗證兩種對戰及備份。東京資料庫另行管理。

遊戲 HTTP 入口先用連線來源及全主機容量限制工作，驗身後再以永久玩家 ID 限制查詢與寫入。私人與山峰 WebSocket 共用玩家工作額度。超量行動由伺服器拒絕，客戶端不會自動重送行棋或報名。靈石讀取維持唯讀，只有有效山峰終局交易可新增獎勵。[用量與驗收方式](PERFORMANCE_POLICY.md)

瀏覽器直接存取的 Supabase Auth、公開宗門資料、個人身分與建角介面另受 Supabase 的授權、RLS 及供應商配額管理。主機端節流只涵蓋經過該程序的流量。對外開放前需依實際部署逐項核對 Data API grants、Auth 限額與帳戶用量；程序內累計計數無法推算供應商帳單或跨主機總用量。

### 真人連線與山峰獎勵防護

- WebSocket 建立後先進入待驗證容量，另有每來源上限及身分驗證期限。已登入的遊戲連線使用獨立容量，戰局恢復名額須通過伺服器的席位判定。
- Render 代理來源只在伺服器設定 `DAO_TRUSTED_PROXY_IPS` 後採用。該值是經部署驗證的直接入口代理 IP，以逗號分隔。只從已知代理連入時才由右向左解析轉發鏈。設定留空或無法驗證鏈條時，HTTP 與 WebSocket 均以直接連線地址限流。驗證 HTTP 與 WebSocket 實際走同一個入口後再設定代理名單。[Render 入口說明](https://render.com/articles/how-render-handles-ddos-attacks)
- 山峰對決的勝負仍由棋局引擎結算。靈石發放與寄宿續期另檢查伺服器的實際落子紀錄。吃掉掌門須雙方至少各有一手，超時或投降須雙方至少各有四手。既往紀錄及已發獎勵不補發、不回收。

公開試玩分支的[主機移植修補](security/cloud-playtest-host-b825dd5.patch)以 `b825dd56fa1d3292b1ee942059b4f6c667943259` 為基準。移植時連同本次的 `server/request-source.mjs`、`server/traffic.mjs` 與 `server/socket.mjs`，保留原有世界、山峰、拍賣的權限和交接檢查。LINE 維持預設關閉。雲端資料庫遷移及開啟登入方式均須另行核准。
