# Art02.1E 本機多視圖幾何實驗

使用 RTX 4060 Laptop（8 GiB）及 16 GB 系統記憶體，隔離根目錄為 `.local-ai/hunyuan/`。原有 TripoSR 安裝與輸出保持獨立。掌門三視圖只在本機處理。

## 輸入及依賴

- 騰訊官方程式版本為 `f8db63096c8282cb27354314d896feba5ba6ff8a`。[Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2)
- 官方權重版本為 `3a761b539b29fe4ff64714813aa9560fd66f5de0`。只取 `hunyuan3d-dit-v2-mv/config.yaml` 與 `model.fp16.safetensors`。權重 4,928,151,562 bytes，實測 SHA-256 為 `d36f5881bcdc56726b73e517cd444c13c60732431622da7268145355c8d38e9c`。[模型卡](https://huggingface.co/tencent/Hunyuan3D-2mv)
- 以專案現有 Python 3.11.9、Torch 2.9.1+cu126 的獨立副本執行。專案專屬 extra 目錄使用 diffusers 0.32.2、transformers 4.48.3、tokenizers 0.21.0、huggingface-hub 0.28.1、accelerate 1.3.0、opencv-python-headless 4.10.0.84、pymeshlab 2023.12.post3、psutil 7.2.2、importlib-metadata 10.2.0、zipp 4.1.2。Windows 成功匯入官方 pipeline。PyMeshLab 有七個選用 DLL 外掛載入警告，本次網格流程使用 scikit-image 及 trimesh。
- 官方示例取自 `assets/example_mv_images/1`。掌門側臉與官方 left 圖都朝畫面左側。原圖唯讀，於記憶體中以 GrabCut 分出人物與灰色背景。兩組輸入均已實際經官方處理器產生形狀為 (1, 3, 3, 512, 512) 的張量，視角索引為 (0, 1, 2)。
- 以 meta parameters 核對官方設定與權重標頭。影像編碼器 727、擴散模型 652、解碼器 266 個 state dict 項目名稱及形狀相符。未用於解碼的點雲編碼器與 pre_kl 不載入。

## 執行與驗收

在專案根目錄依序執行，第一組成功匯出才可使用第二組。入口要求可用 RAM 4,096 MiB 及可用 VRAM 5,700 MiB。三個視角共同進入影像編碼器，每個階段結束後釋放該階段權重。固定 seed 12345、30 步、192 網格解析度、每批 2,048 點，僅匯出幾何。

```powershell
.local-ai/hunyuan/runtime/python.exe -B tools/art02/hunyuan_local.py example
.local-ai/hunyuan/runtime/python.exe -B tools/art02/hunyuan_local.py master
```

`hunyuan_clay.py` 使用 Blender 的 factory startup 與 disable autoexec，讀取既有工作室鏡頭並直接覆寫記憶體內的材質槽。參數 A、B 讀取兩版母模，C、D 使用 `--run` 指定對應的本機掌門輸出，並核對 GLB 雜湊。每組輸出 front、side、back、face、silk 五張。比較圖及私人模型只存於忽略目錄。

本輪已完成 A、B、C 共 15 張 Blender 灰模渲染。Art01.1 側面的袖口內緣及張開的手指可辨，TripoSR 臉部缺少眼瞼與唇線，背髮與長袍輪廓黏合。官方示例啟動前可用 RAM 先後測得 3,000 及約 3,550 MiB，低於門檻；尚無 Hunyuan 生成品質、面數或推論效能實測。

騰訊社群授權包含可用地區、可接受用途、再散布及一定規模使用者等條件。歐盟、英國及韓國在授權地區之外，地區限制亦涉及輸出。本機驗證不代表全球發行已取得授權。權重及輸出均留在本機。[官方條款](https://huggingface.co/tencent/Hunyuan3D-2mv/blob/main/LICENSE)
