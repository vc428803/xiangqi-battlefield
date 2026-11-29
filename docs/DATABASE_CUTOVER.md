# 本機遊戲資料庫交接

私人房與山峰對決共用同一個 PostgreSQL 資料庫。私人房依房號入席，山峰對決由抽選配置席位。兩者沿用各自的准入與超時規則，透過同一個棋局結算函式及戰績查詢介面連接前端。Google 身分與永久修士 ID 沿用原資料。

## 原始資料及輸出

| 用途 | 來源與識別 |
| --- | --- |
| 私人好友對決 | 原本的 `.local-ai/pvp/matches.sqlite`。rooms、seats、actions、private_player_names 分別對應 `dao_game.private_rooms / private_seats / private_actions / private_names`。 |
| 山峰對決 | 同一個指定本機資料庫內繼續使用 `dao_peak.matches / seats / actions`、報名池及每日場次。 |
| 戰績 | `dao_game.player_results` 以 mode、來源場號及永久玩家 ID 識別一筆玩家戰果。來源場號保持原值，兩種模式擁有不同識別空間。 |
| 交易 | 後端在同一筆交易鎖住房間，驗證玩家、版本及截止時間，寫入唯一行動序號、終局快照與席位狀態。戰績檢視直接取用終局。 |
| 備份及驗收 | `.local-ai/database-backups/`。備份、認證、測試資料目錄與含真人資料的畫面留在本機。 |

## 安全切換順序

1. 確認既有叢集的資料目錄、埠與持有該程序的啟動器。將 `DAO_PEAK_SESSION` 指向既有的 `session-…`。維護認證使用本機已授權的 pgpass 或安全程序環境。連線核驗 loopback、埠、資料庫名稱、實際資料目錄與驗收 schema。請勿以 `peak:init` 取代有歷史資料的叢集。
2. `node tools/backend/backup-private.mjs` 使用 SQLite 線上備份，從獨立還原副本驗證 integrity_check、外鍵、各表筆數及內容摘要。`npm run game:backup` 在 PostgreSQL 唯讀一致快照執行 pg_dump，在同一隔離叢集新增獨立的還原驗證資料庫，以 pg_restore 還原並逐表比對筆數與所有資料列摘要。維護角色需要既有讀取及在該叢集建驗證資料庫的權限。備份失敗應保留來源與診斷資料。
3. 先檢查有無未完成的舊規則對局，並安排本機服務交接。舊版 5176 啟動器結束時可能會連帶關閉 PostgreSQL。應在驗證還原後，安排該資料目錄交由獨立 PostgreSQL 程序持續服務。禁止用舊啟動器另建空庫來模擬升級。切換時停止接受私人新行動，待目前交易結束並釋放舊私人主機鎖。確認只有一個山峰排程服務主持對局。
4. `npm run game:migrate` 需要既有山峰 schema。它取得舊房間服務鎖與 SQLite 寫入保留鎖，再次備份兩個來源、還原驗證、套用新增的 009 migration 並匯入。原始規則版本、席位、請求 ID、勝方、手數與時間均保留。未知的舊開始時間維持空值。分批插入與逐欄比對處在同一 PostgreSQL 交易；既有鍵若指向不同資料，整筆匯入回滾。
5. 比對成功才建立本機切換標記 `.local-ai/pvp/postgres-cutover.json`。同一來源可安全重試。5173 重新啟動後，以同一個連線池讀寫私人與山峰資料；山峰報名另受既有功能開關控制。切換後 PostgreSQL 無法連線時啟動失敗。若切換後已產生新戰局，應停止寫入並從已驗證 PostgreSQL 備份與後續交易復原，切勿移除標記直接回舊資料庫。
6. 兩個真人帳號分別驗證兩類戰績、開始／恢復／完成私人房、山峰抽選與結算，並與資料庫核對。舊 SQLite 原檔與備份持續保留。東京環境的權限、報名開關與 Migration 均獨立管理。

## 隔離回歸

從專案根目錄執行 `npm run test:db` 驗證宗門、山峰名額、結算與跨日。`npm run test:game-db -- <已驗證的私人還原副本路徑>` 會在 `.local-ai/dao-postgres-tests/` 建立隔離叢集；同一份私人備份匯入兩次，再比對兩位玩家的當代規則勝敗與原始每筆結果，執行雙 WebSocket 對戰及 21 表還原檢查，最後在測試工作目錄實際執行切換命令兩次。該命令只停止自己建立的測試叢集。

## 本輪驗證範圍

2026-11-29 的真人對局結束後，SQLite 備份含 2 個房間、4 個席位、100 筆行動、2 筆名稱。97 手的舊棋例與 3 手的新棋例分開保存。瀏覽器結果見 [個人論道戰績](PLAYER_RECORDS.md)。隔離測試使用獨立 PostgreSQL，覆蓋重複匯入、來源與目標的一致性、兩端 WebSocket、行動冪等、重連、逾時、投降與多頁資料。

原山峰叢集位於 `.local-ai/peak-acceptance/session-oJEG1f/data`，資料庫 `dao_peak_test`，本輪確認埠號 58209。既有 SCRAM 維護連線尚未配置，本輪只在獨立叢集執行還原與匯入演練。原叢集的山峰戰績筆數、備份、還原與切換仍待驗證。取得可用的安全連線後由第 2 步繼續。
