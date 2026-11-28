# Art02.1D 本機驗證紀錄

Windows x64，從 `b48e85f` 開始。所有環境、來源、模型、候選輸出均置於 Git 忽略的 `.local-ai/triposr`。CPython 3.11.9 使用官方 embeddable ZIP，SHA-256 為 `009d6bf7e3b2ddca3d784fa09f90fe54336d5b60f0e0f305c37f400bf83cfd3b`，比對 Python 官方 Sigstore bundle 公布的 digest。將 pip 25.3 wheel 依 PyPI SHA-256 核對後解至 runtime/Lib/site-packages，並在 python311._pth 新增 Lib/site-packages。完整套件版本見 triposr-win311.txt。torch 與 torchvision 使用官方 cu126 wheel 索引，其餘使用 PyPI；antlr4-python3-runtime 4.9.3 為純 Python source distribution。安裝工具只使用專案內 runtime、暫存及套件目錄。

| 元件 | 已安裝版本或來源 |
|---|---|
| TripoSR | [官方原始碼](https://github.com/VAST-AI-Research/TripoSR/tree/107cefdc244c39106fa830359024f6a2f1c78871)，放在 source/TripoSR；MIT，保留原 LICENSE |
| 官方 checkpoint 與 config.yaml | [固定 revision](https://huggingface.co/stabilityai/TripoSR/tree/5b521936b01fbe1890f6f9baed0254ab6351c04a)，放在 model/；checkpoint 1,677,246,742 bytes，SHA-256 已與 LFS 比對 |
| DINO 架構設定 | [固定 revision 的 config.json](https://huggingface.co/facebook/dino-vitb16/blob/f205d5d8e640a89a2b8ef0369670dfc37cc07fc2/config.json)，放在 model/vit-config.json。DINO 權重已包含於 TripoSR checkpoint |
| 加速 | PyTorch 2.9.1+cu126、torchvision 0.24.1+cu126、NVIDIA 566.07。已實際在 CUDA 建立張量並讀回；pip check 通過 |
| 網格與烘焙 | Windows wheel 的 scikit-image 等值面擷取、xatlas、ModernGL。未安裝全域編譯器或 CUDA Toolkit。直接貼圖為預測顏色 |

## 執行順序

以專案內 runtime/python.exe 執行 tools/art02/triposr_local.py：

1. `prepare` 以固定版原始碼建立獨立推論副本，改用本地 ViT 設定、CPU marching cubes 及明確的 weights_only、mmap 載入。
2. `check` 僅量測資源。首次量測總 RAM 15,740 MiB，可用 323 MiB。第一次 example 啟動前可用 610 MiB，保護檢查於載入權重前退出。4 GiB 可用 RAM 是這個實驗的保守起跑門檻，尚無完整推論峰值實測。
3. `example` 使用官方 chair.png，輸出至 output/example/時間戳。預設 256 網格取樣、2048 顏色貼圖，保留 raw.obj。成功後以 Blender `--background --factory-startup --disable-autoexec --python-exit-code 1 -P tools/art02/review.py -- --triposr-run <輸出目錄>` 驗收。
4. 公開示例實際匯入及渲染成功後，才以 `master` 讀取本地 front.png，使用相同流程。side.png、back.png 僅供比對。

現階段尚無示例或掌門生成物。依賴匯入、CUDA 探測及容器格式檢查不代表正式推論、材質烘焙或人工美術驗收成功。

## Art02.1D.1 記憶體診斷

唯讀取樣顯示可用 RAM 519 MiB，重新預檢為 466 MiB，顯存分別可用 5618 與 5645 MiB。沒有能確認工作結束且可安全回收的程序，因此主動釋放量為零。系統管理的分頁檔已在使用，commit charge 約 55.0 GiB，limit 約 60.5 GiB。兩次取樣的差異為系統活動。4 GiB RAM 與 5700 MiB VRAM 門檻仍有效；本次未載入 checkpoint。

下一次符合門檻的推論改用每批 4096 點、192³ 網格與 1024² 顏色貼圖。192³ 的採樣點數為原 256³ 的 42.2%，1024² 的圖素數為原 2048² 的 25%；實際總峰值與品質差異仍待量測。沿用 weights_only 及 mmap，載入時使用 assign=True，少一次權重資料複製；建構模型時的初始配置仍存在。產生 triplane 後釋放只供編碼使用的四個模組；等值面查詢使用 GPU 分批執行，marching cubes 在 CPU 執行，之後釋放取樣格及 GPU triplane，使用 CPU decoder 查詢貼圖顏色。正式輸出會記錄設定與峰值。第 3 步的舊預設由本節取代。
## Art02.1D.2 官方示例首次完成

chair.png 已以 4096 點分批、192³ 採樣及 1024² 色圖完成本機推論。首次輸出後，Windows 峰值統計的 handle 參數失敗；已改用指標寬度的 pseudo-handle，並以小型實際呼叫驗證。依輸出時間戳估計生成至匯出約 49.9 秒，該次未取得可信的 RAM 或 GPU 峰值。保留原始 OBJ 及建模空間版本；轉為 glTF Y-up 的 chair GLB 為 2,045,264 bytes，45,928 個三角面。Blender 5.2.2 已安全匯入，正面渲染檢查確認直立方向。材質有內嵌顏色貼圖，沒有 ORM 或法線貼圖。示例及其渲染僅保存在隔離目錄。
