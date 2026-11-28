# 專用測試環境與 Google OAuth

1. 由所有者核准並建立專用 Free 測試專案，例如 dao-battlefield-dev。未來 production 使用獨立 project ref。不要連結既有公司的資料庫。僅本機 SQL 驗收可執行 npm run test:db（需要 initdb、pg_ctl、psql）。
2. 在 Google Cloud 建立 Web application OAuth client，設定應用程式、測試使用者及必要的身分範圍。在 Google「Authorized redirect URIs」填入 Supabase Google provider 頁面顯示的確切網址，通常為 https://<dev-ref>.supabase.co/auth/v1/callback 。Google Client ID 和 Secret 僅在該測試專案 Auth → Providers → Google 填入。
3. Supabase Auth → URL Configuration 設定 Site URL 為本次測試站；加入實際回跳，例如 http://localhost:5173/auth/callback 。127.0.0.1 與 localhost 是不同 origin，選用一致者。未來正式站精確加入 https://<site>.pages.dev/auth/callback 。正式與預覽環境不要共用 OAuth 白名單與資料庫。
4. 在專案 .env.local 或該 Pages 環境配置 VITE_SUPABASE_URL 與 VITE_SUPABASE_PUBLISHABLE_KEY，只用 Dashboard 所示的 publishable key。重新啟動 Vite 或重新建置。不要傳送秘密至聊天或 Git。
5. 核對目標 project ref 後，先在專用測試 DB 依檔名順序套用兩份 migration，再驗證 Google 登入、首次建角、重新整理、登出、兩玩家隔離與未加入宗門。正式 migration、對外註冊與網站發布另行核准。不要在正式庫跑 seed、reset 或政策測試腳本。

[Supabase Google 設定](https://supabase.com/docs/guides/auth/social-login/auth-google) · [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
