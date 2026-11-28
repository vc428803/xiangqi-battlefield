# Cloudflare Pages Free 部署準備

核准公開網站後，才把專案連到 Pages Free。選 Vite、專案根目錄、Node 24、npm ci、建置命令 npm run build、輸出 dist，使用免費 pages.dev HTTPS 網址。先建立隔離預覽，再分別設定正式和預覽環境的兩個公開 Vite 變數。不得上傳整個工作目錄。

public/_redirects 將 /auth/callback 內部改寫至 /index.html；地圖首頁及 /#battle 使用同一個 SPA。回呼保留查詢直到 SDK 交換 PKCE code。public/_headers 將回呼設 no-store、no-referrer，帶內容雜湊的 /assets/ 允許 immutable 快取。固定檔名的地圖、圖集、GLB 使用平台預設重新驗證。建置後 check-build.mjs 核查數量、單檔大小、額外 HTML、測試入口及常見金鑰格式，任何命中都讓建置失敗。這項掃描不能證明任意字串都不是秘密。

本機 production preview 已實測首頁、直接進入 callback、重新整理與演練。部署後仍須以公開 HTTPS 實測回跳、瀏覽器信任鏈、回應標頭及不同環境隔離。Free 上限與用量見容量文件。[Cloudflare Pages](https://developers.cloudflare.com/pages/) · [限制](https://developers.cloudflare.com/pages/platform/limits/)
