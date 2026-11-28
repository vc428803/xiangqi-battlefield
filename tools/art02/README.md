# Art02.1A 掌門單次實驗

離線準備以專案根目錄為工作目錄，使用系統現有 Python 3.14 標準函式庫。沒有前端入口。人物參考的交付條件見 [三視圖規格](../../art/reference/art02/sect-master/README.md)。

## 官方介面與報價

2026-11-28 核對 [Multi-Image to 3D](https://docs.meshy.ai/en/api/multi-image-to-3d)、[API 價目](https://docs.meshy.ai/en/api/pricing)、[免費餘額查詢](https://docs.meshy.ai/en/api/balance)。模型 meshy-7.1、standard 幾何、meshy-7 紋理、2k、PBR、GLB 與關閉 remesh。報價 30 credits。此為文件報價；服務沒有隨請求傳入的硬性費用上限。真正提交前重新核價並以專用金鑰限制額度，禁止自動儲值。若無法保證餘額與消費政策符合核准的上限，保留 plan。

## 執行與中斷復原

- Python -B tools/art02/test_meshy.py 執行離線測試。測試不需金鑰，使用本機暫存的模擬圖片與既有 GLB，測試暫存位於 art/local/art02。
- Python -B tools/art02/meshy.py plan 驗證 front.png、side.png、back.png 的 PNG 結構、CRC、解壓大小、像素尺寸和檔案相異性，列出參數及雜湊。人物與權利仍須視覺審查。
- balance 指令讀取目前程序的 MESHY_API_KEY，僅向官方 API 查餘額。採用現有安全環境注入，憑證不經命令列、文件或前端傳遞。
- submit 需要額外明示上傳及消費許可，且必須傳入完全相符的 --approved-upload-and-credits 額度。CLI 預設僅 plan。本階段禁止對真實服務執行 submit。
- 送出前排他建立 submission.claim，task.json 採原子寫入。即使 POST 回應遺失亦不可移除 claim 重新提交。先由帳戶任務紀錄核實時間及對應的唯一任務，再使用 resume 的 --verified-account-task-id 接回；有疑義時保持封鎖。
- resume 每十秒查詢，最多半小時。斷線、限流或逾時後可再次 resume；只查既有任務。終態紀錄包含回報點數。完成時從官方 assets.meshy.ai 下載 GLB 與回傳的各組圖層。下載網址與金鑰不寫入報告。SHA-256 採下載內容與落盤檔案比對，非官方獨立簽章。應在官方下載網址到期前執行。
- 記錄與模型位於已忽略的 art/local/art02/sect-master/。務必保存此資料夾；刪除會破壞本機防重複提交機制。工具不會自動重新購買、提交或補做其他付費任務。

## Blender 驗收

Blender 5.2.2 啟動參數為 --background --factory-startup --disable-autoexec --python-exit-code 1 -P tools/art02/review.py。離線實測另外傳入 -- --fixture。正式模式需取回 GLB 且通過任務紀錄雜湊比對。可透過 --yaw 調整未知來源模型的朝向。

驗收工具只接受內嵌資源的 glTF 2 GLB，以獨立攝影棚匯入。報告檢查面、頂點、非流形邊、退化面、孤島、UV、材質及貼圖。分離性統計包含材質槽及連通元件；實際人體、髮束與服裝的邊界仍須看模型。掌指特寫額外採 A-pose 外側輪廓估計，寬袖可能遮住手指。

保留 Art01.1 攝影棚的正側背、臉、手及布料鏡位，依角色全高等比校正，將地面升至無底座角色的腳底。另拍灰模、換光與縮圖，產生 comparison.html 和 inspection.json。offline-review 內的渲染是本機舊資產的驗收流程樣本。正式生成物使用獨立的 review 目錄。
