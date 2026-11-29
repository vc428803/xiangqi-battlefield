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
