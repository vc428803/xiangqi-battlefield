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

1. 確認既有叢集的資料目錄、埠與持有該程序的啟動器。備份時將 `DAO_PEAK_SESSION` 指向原始叢集。維護認證使用本機已授權的 pgpass 或安全程序環境。連線核驗 loopback、埠、資料庫名稱、實際資料目錄與驗收 schema。
2. `node tools/backend/backup-private.mjs` 使用 SQLite 線上備份，從獨立還原副本驗證 integrity_check、外鍵、各表筆數及內容摘要。`npm run game:backup` 在 PostgreSQL 唯讀一致快照執行 pg_dump，在同一隔離叢集新增獨立的還原驗證資料庫，以 pg_restore 還原並逐表比對筆數與所有資料列摘要。維護角色需要既有讀取及在該叢集建驗證資料庫的權限。備份失敗應保留來源與診斷資料。
3. 先完成原庫的備份與還原演練，再安排寫入交接窗口。舊版 5176 啟動器結束時會連帶停止其 PostgreSQL。先暫停新報名、抽選與兩種對局的寫入，等待既有交易結束；保留原叢集與 SQLite 原檔。以最後一致的來源資料建立獨立的本機工作副本，在升級前逐表比對來源與副本。若備份後仍發生寫入，須重新取得最後資料並再次比對。
4. 將 `DAO_PEAK_SESSION` 改指已核對的**工作副本**。先檢查副本的實際 schema、歷史規則版本及未完成的舊對局。檢查 006–008 遷移的適用性後才在副本補齊必需變更。`npm run game:migrate` 會寫入選定的叢集並建立切換標記，本步只可對工作副本執行。它取得舊房間服務鎖與 SQLite 寫入保留鎖，備份並還原驗證，套用 009 migration 並匯入。原始規則版本、席位、請求 ID、勝方、手數與時間均保留。未知的舊開始時間維持空值。分批插入與逐欄比對處在同一 PostgreSQL 交易；既有鍵若指向不同資料，整筆匯入回滾。
5. 比對成功才建立本機切換標記 `.local-ai/pvp/postgres-cutover.json`。同一來源可安全重試。5173 重新啟動後，以同一個連線池讀寫私人與山峰資料；山峰報名另受既有功能開關控制。切換後 PostgreSQL 無法連線時啟動失敗。若切換後已產生新戰局，應停止寫入並從已驗證 PostgreSQL 備份與後續交易復原，切勿移除標記直接回舊資料庫。
6. 兩個真人帳號分別驗證兩類戰績、開始／恢復／完成私人房、山峰抽選與結算，並與資料庫核對。舊 SQLite 原檔與備份持續保留。東京環境的權限、報名開關與 Migration 均獨立管理。

## 隔離回歸

從專案根目錄執行 `npm run test:db` 驗證宗門、山峰名額、結算與跨日。`npm run test:game-db -- <已驗證的私人還原副本路徑>` 會在 `.local-ai/dao-postgres-tests/` 建立隔離叢集；同一份私人備份匯入兩次，再比對兩位玩家的當代規則勝敗與原始每筆結果，執行雙 WebSocket 對戰及 21 表還原檢查，最後在測試工作目錄實際執行切換命令兩次。該命令只停止自己建立的測試叢集。

## 本輪驗證範圍

2026-11-29 的真人對局結束後，SQLite 備份含 2 個房間、4 個席位、100 筆行動、2 筆名稱。97 手的舊棋例與 3 手的新棋例分開保存。瀏覽器結果見 [個人論道戰績](PLAYER_RECORDS.md)。隔離測試使用獨立 PostgreSQL，覆蓋重複匯入、來源與目標的一致性、兩端 WebSocket、行動冪等、重連、逾時、投降與多頁資料。

原山峰叢集位於 `.local-ai/peak-acceptance/session-oJEG1f/data`，資料庫 `dao_peak_test`，本輪確認埠號 58209。既有 SCRAM 維護連線尚未配置，本輪只在獨立叢集執行還原與匯入演練。原叢集的山峰戰績筆數、備份、還原與切換仍待驗證。取得可用的安全連線後由第 2 步繼續。

### 原叢集與同名備份的辨識

2026-11-29 再次核對。PostgreSQL 18 的 `pg_controldata` 顯示原叢集正在執行，系統識別碼為 `7713422376505984048`。舊啟動器使用隨機維護密碼，完成初始化後移除臨時密碼檔。在目前 Windows 帳號的標準 pgpass、專案設定及既有維護環境中均未找到可用連線。對 58209 的唯讀、不提示密碼連線得到伺服器要求提供密碼的回覆。原叢集的真人山峰場數仍未知。

本輪盤點的五份舊 PostgreSQL 還原清單各有 21 張表，山峰對局表皆為零筆，且缺乏來源叢集識別。它們保留作為測試證據。新的備份清單在同一份一致快照記錄來源系統識別碼、PostgreSQL 版本與快照時間，並在還原驗證前後核對 dump 的 SHA-256。用 `node tools/backend/check-peak-backup.mjs <備份目錄> <從原叢集取得的系統識別碼>` 可離線複查來源紀錄與備份內容。此檢查適用於本機受信任的清單；切換時仍須比對最後的來源資料與實際工作副本。

私人 SQLite 已另做線上備份並從副本重驗完整性、外鍵與資料摘要。此次資料為 2 個房間、4 個席位、100 筆行動及 2 筆名稱。

獨立的 PostgreSQL 回歸叢集已將這份私人備份匯入兩次，原始房號、席位與勝負核對一致。隔離叢集的 21 張表通過實際還原比對；指定其他叢集識別、缺少來源紀錄、改動 dump 位元組三種檢查均如預期拒絕。山峰回歸涵蓋抽選、結算與跨日。這些測試使用本機隔離環境。正式切換後仍須另驗青嵐測試甲與韓立的兩種真人對局、戰績及重新登入。

如原維護憑證已遺失，可另行核准一次 Windows VSS 儲存磁碟區快照。原叢集的 WAL 位於標準資料目錄，檢查時沒有外部 tablespace。快照會涵蓋該磁碟區；僅將本專案完整資料目錄及 WAL 從同一快照複製至專案的受限備份位置，在獨立工作副本驗證 PostgreSQL 復原，並保留未啟動的備份。磁碟快照可保全資料；後續 SQL 驗證仍需合法維護途徑。正式交接以前 5173 沿用原有資料來源；先前 SQLite 真人棋局僅是遷移輸入。[PostgreSQL 18 檔案系統備份](https://www.postgresql.org/docs/18/backup-file.html) · [Windows VSS](https://learn.microsoft.com/en-us/windows-server/storage/file-server/volume-shadow-copy-service)

### 單次 VSS 救援預檢（2026-11-29）

使用者已核准一次 C: 快照。已驗證目標為 PostgreSQL 18.1、PID 48372、監聽 `127.0.0.1:58209`，系統識別碼與上列原叢集相符。WAL 在 PGDATA 的 `pg_wal`，`pg_tblspc` 為空。預檢時 PGDATA 與上層目錄未發現檔案系統重新導向。Windows 程序的有效權杖未啟用 Administrators 或 Backup Operators 身分，因此停在建立快照之前。山峰真人對局筆數待 SQL 核對，5173 仍使用切換前的配置。

專用工具 [rescue-peak-vss.ps1](../tools/backend/rescue-peak-vss.ps1) 預設只做來源與權限檢查。已在一般 Windows 權杖實測預檢，並用隔離檔案驗證複製、空檔案、空目錄及 SHA-256 比對。實際 VSS、WAL 重播及原山峰資料還原仍待執行。

具備本次備份權限的 Windows PowerShell 5.1 程序可執行 `tools\backend\rescue-peak-vss.ps1 -Capture`。腳本只接受固定叢集，備份位置是 Git 忽略的 `.local-ai/database-backups/peak-vss-7713422376505984048/`。建立快照前先限制目的地 ACL 並寫入一次性標記。成功複製後，依凍結來源逐檔驗證並留下清單，只按這次傳回的快照 ID 清理。若複製或驗證中斷，須先核對同一 ID 與備份目錄再續救，切勿建立第二份快照。[Microsoft VSS 權限說明](https://learn.microsoft.com/en-us/windows/win32/vss/security-considerations-for-requesters)

後續只能啟動獨立工作副本，啟動前需核驗資料與設定檔路徑、外部命令、複寫設定、loopback 連接埠及合法維護連線。核對 WAL 復原、資料列、最終寫入及回退點之後才切換。此次真人驗收要求每手 30 秒；目前程式的新對局預設為 180 秒，山峰歷史棋局依其已保存的 `turn_seconds` 執行。須在切換與真人驗收時單獨核對這項差異。
