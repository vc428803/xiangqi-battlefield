# 免費容量規劃（2026-11-29 查核）

| Supabase Free | 額度 |
|---|---|
| 資料庫 / Storage | 每專案資料庫 500 MB；物件 Storage 1 GB |
| Auth | 50,000 MAU |
| Edge Functions | 每月 500,000 次 |
| Realtime | 200 條尖峰連線；每月 2,000,000 則訊息 |
| API 與傳輸 | API 次數不限；5 GB egress，另有 5 GB cached egress。兩類獨立計算。 |
| 專案與休眠 | 最多 2 個有效 Free 專案；閒置一週可暫停 |
| 備份 | Free 不含自動備份及 PITR；發布前安排經核准的加密匯出與還原演練 |

[官方價格](https://supabase.com/pricing) · [官方用量表](https://supabase.com/docs/guides/platform/billing-on-supabase) · [備份](https://supabase.com/docs/guides/platform/backups)

Cloudflare Pages Free 每月 500 次建置、同時 1 次、單次限 20 分鐘，單站最多 20,000 檔，單檔 25 MiB。此專案使用靜態 Pages，地圖 GPU 繪製在玩家裝置。[官方限制](https://developers.cloudflare.com/pages/platform/limits/)

容量假設為 5,000 註冊、每日 100–500 活躍、20–100 同時在線，尚無多人壓測。若每位活躍玩家每日產生 20 次、平均 2 KB 的帳號 API 回應，每月約 600 MB（不含協定開銷）；圖集另由 Pages 提供。即使 5,000 人當月全數登入，也只動用 MAU 額度的 10%。未來若 100 人各開兩個通道連線或多個分頁，連線尖峰可能先成為限制；推播扇出、戰局歷史與稽核保留期須另行估算。

每週查看 Supabase Usage 的 DB 大小、傳輸、活躍人數、函式次數與 Realtime 峰值，以及 Pages 建置次數。建議 70% 查詢增長來源、85% 停止非必要訂閱、95% 由未來建立新戰局的伺服器入口限流，保留既有對局與訪客頁。這些是營運門檻建議，本版未部署自動限流或自動升級。

私人 PvP 提供本機入場限制。雲端部署、供應商配額及候補席策略見[真人對戰容量評估](PVP_CAPACITY.md)。雲端方案尚未啟用。
