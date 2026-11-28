# Art03.2 仙域整體美術驗收

獨立預覽使用正式仙域、標準畫質、原有 32 子開局與正式棋盤攝影機。A 顯示原有遊戲美術，B 只換兩名掌門及其材質，C 再換全盤底座與銘牌，D 再換地表材質、接觸陰影、光照、反射及色調映射。每次比較皆使用相同解析度。正式對局與第六版 Blender 母模沿用原檔。

## 查看畫面

| 比較 | 實際 Three.js 截圖 |
|---|---|
| 同距離的完整棋盤 | [A、D 上下對照](battlefield.jpg) · [A 原圖](board-A-red-off.jpg) · [B 原圖](board-B-red-off.jpg) · [C 原圖](board-C-red-off.jpg) · [D 原圖](board-D-red-off.jpg) |
| 掌門及陣營辨識 | [原掌門、第六版紅方與黑方](gallery.jpg) · [七職業並列](roles-D-red-off.jpg) |
| 底座、法器與近景 | [同光源底座對照](pedestals.jpg) · [臉部](face-D-red-off.jpg) · [金環與髮冠](halo-D-red-off.jpg) · [拖曳旋轉後](gallery-orbit.jpg) |
| 換光及輝光 | [同模型、同鏡位換光](light.jpg) · [D 微量 Bloom](board-D-red-on.jpg) |

人物高度含金環對齊原版約 0.786 世界單位，雙腳置於原底座上緣。近景另從可攜母模匯出較密的髮束與一層表面細分，棋盤使用原預覽網格。絲綢以原創提花、獨立的紅黑染色及 sheen 呈現；皮膚、頭髮、古金、玉佩各自設定反射。人物皮膚來自可攜版，沒有載入私人皮膚貼圖。所有交付圖片皆為 Chromium 即時畫面或由這些畫面排版。

青石底座使用旋轉剖面、程序石脈、古金曲線、嵌玉及同一張職業銘牌圖集。32 個底座沿用紅黑兩批 InstancedMesh、棋子 ID 登記、血條及座標轉換。在 D 棋盤以滑鼠點擊中央紅方散修的底座邊緣，讀回「紅方 · 散修 (4, 6)」。Gallery 以 OrbitControls 實際拖曳旋轉截圖。

D 的地面採青灰色粗糙面與原有凹凸圖，主光轉至暖色前側，冷輪廓光勾出髮束與金環，使用 2048 陰影及一批共同繪製的接觸陰影。環境反射使用本機建立的 RoomEnvironment 與 PMREM。採 sRGB 輸出、AgX 映射及 1.08 曝光，棋盤霧距 17–42。預設關閉 Bloom；另測 1.2 閾值、0.12 強度與 0.25 半徑。

## 實測與判讀

Windows、Chrome 145.0.7632.119、RTX 4060 Laptop GPU、ANGLE D3D11。桌面 1200 × 800，畫布 1200 × 754，DPR 1。各靜止棋盤暖機後取 90 幀，逐幀重設 renderer.info，保留所有陰影及後處理 pass 的繪製量。記憶體為 CDP Runtime.getHeapUsage 的 JS 已用堆積單次快照；另存 WebGL 幾何與貼圖數量。未獨立量測 GPU 時間、VRAM bytes 或實體手機。[原始數據及互動紀錄](metrics.json)

| 模式 | FPS | P95 ms | Draw calls | 全幀三角面 | JS heap MiB |
|---|---:|---:|---:|---:|---:|
| A | 60.0 | 16.9 | 236 | 388,098 | 53.5 |
| B | 60.0 | 17.0 | 334 | 3,646,510 | 43.7 |
| C | 60.0 | 17.0 | 334 | 3,758,638 | 32.7 |
| D | 60.0 | 17.0 | 335 | 3,760,174 | 56.7 |
| D 微量 Bloom | 60.0 | 16.8 | 349 | 3,760,188 | 33.5 |

新底座在棋盤距離的主要改善是石台邊緣、細金環及接地輪廓。玉石和職業銘牌在近景更容易分辨。D 的遠方山門和黑方背排仍偏灰；Gallery 可看見額髮、眉鬚與眼下的線條感。七職業並列仍有寫實程度差異，尤其是體修與法修。兩名掌門讓每幀增加 3,258,412 個三角面；效能瓶頸的 GPU 時間尚未分項量測。桌面接近更新率上限，不能由此推定正式棋盤或手機的效能餘裕。微量 Bloom 增加 14 次繪製，正常距離下視覺收益小。

## 重現

從根目錄以 Blender 背景模式和停用自動執行腳本的設定執行 `tools/blender/art03_1/preview_mesh.py` 產生棋盤研究網格，另加 `-- --gallery` 產生 Gallery 網格。兩檔都在 Git 忽略的 fixtures/art03_1-local 內。啟動 Vite 開發伺服器後開啟 `/fixtures/realm-review.html`。使用模式、鏡位、陣營及輝光選單核對差異；正式 production build 不含該頁或兩份研究網格。桌面預設本機埠 5173 時，`node tools/art032/capture.mjs` 量測並截圖，再以已有 Pillow 的 Python 執行 `tools/art032/sheets.py` 生成上下比較圖。

遊戲測試 126 項及 Meshy 離線測試 9 項通過。ESLint、production build 及差異空白檢查通過；Vite 仍提示主要 bundle 超過 500 kB。等待人工美術驗收。
