# 登入與資料存取

瀏覽器只配置 Dao Battlefield 專案 URL 和 sb_publishable_ 公開鍵。OAuth 走 Google → Supabase Auth → 網站 /auth/callback 的 PKCE 流程。Site URL 與回跳白名單須精確設定。登入狀態僅驅動畫面，Data API 提供的 JWT 宣告及 DB auth.uid() 才決定哪些列可讀寫。SDK 需要在瀏覽器持有該玩家自己的 session；第三方分析及錯誤回報不得收集 callback URL 或 SDK session。官方金鑰及 Google client secret 只在供應商後台管理。

| 操作者 | 允許 |
|---|---|
| 訪客 | 公開山峰、領地、宗門公開欄位與彙總人數；單機遊戲 |
| 已登入玩家 | 上述權限，加本人 profile 的讀取、合法欄位建立或更新，以及本人宗門關係讀取 |
| 伺服器 | 後續明確核准的成員、戰鬥及領地交易；本版沒有公開操作端點 |

公開 schema 的七表均啟用 RLS，先撤除 public、anon、authenticated 的既有授權，再依需求開放。帳號 ID 不能更新，角色、領地、戰局、稽核均無客戶端寫入權。sect_directory 刻意以 owner 執行固定的聚合查詢，只輸出公開欄位，避免把成員名單公開。Google 電郵與登入資訊留在 auth schema。

本機 npm run test:db 只建立專案 .local-ai 內的新叢集，使用隨機密碼、loopback 臨時埠與獨立資料目錄。psql 明確指定連線參數；完成後關閉該叢集。測試在真正 PostgreSQL 角色及政策上執行，auth.users/auth.uid() 和請求 JWT 宣告由測試模擬。Hosted Supabase 的 JWT 簽章、PostgREST、Google OAuth、正式備份與公開 HTTPS 尚待測試環境驗收。
