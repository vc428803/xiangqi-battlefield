# 玩家身分與後端邊界

首頁繼續以靜態檔呈現台灣地圖。AccountPanel 讀取 Zustand 帳號狀態，官方 supabase-js 負責 PKCE、session 保存及 refresh。帳號服務未設定時停留於訪客模式。首次登入待修士選好名稱才 INSERT profile，主鍵就是 auth.users.id；遇到雙分頁同時建角時，讀回第一筆成功資料。profile 查詢失敗時提供重試，只有成功查得空資料才顯示建角。

目前雲端資料流只有 Auth 及 Data API 的個人資料、本人有效宗門關係。公開地圖上的五個宗門及展示人數屬單機世界設定。真實帳號的宗門從 sect_members 讀取，正式領地資料初始化為 104 筆無主。大型圖集、地形與 GLB 維持靜態傳送。登出結束本裝置 session。

## 後續伺服器結算

src/game/commands/round.ts 及 combat、movement、skillResolution、terrain/objectives、cultivation/formations、match/victory 形成可用 Vitest 獨立執行的規則鏈。React 與 Three.js 展示元件不參與命令判定。未來 Edge Function 要從已驗證 JWT 取得發令者，查詢當局參與關係、引擎版本與 state_version，驗證己方指令；雙方鎖定後呼叫同一套純函式，在一次交易中比較舊版本並保存結果，依操作 ID 去重。Realtime 只通知已允許公開的回合狀態，部署中的敵方指令維持私密。移植前須處理 Deno 相對 import 與共享模組打包，並以同一組對局快照核對前後端輸出。本階段沒有部署結算函式或開啟訂閱。

## 重新整理與切換身分

已連接帳號服務時，首次畫面先顯示「正在讀取修士身分…」。Session 恢復後以該使用者 ID 查詢雲端 profile，再顯示名稱。切換身分會清除舊 profile 與宗門資料；較早發出的查詢即使延遲回應，也不能覆寫新玩家。玩家可在修士面板核對 ID。
