# Blender 資產製作與交接

Phase 07.1C.2 驗證兩個掛點：仙域前後主山門與修仙掌門。以 a87c264c435cec11e9d0b199839dfa0368ad4ef9 為基準。[正式參考](art-reference/dao-battlefield-art-reference.png) · [美術評估](ART_DIRECTION.md) · [32 子實景](phase071c2/board-standard.jpg)

## 從零重建

Windows 本機 Blender 5.2.2 LTS，自帶 bpy、NumPy、glTF 2.0 匯出器與 Cycles。從 repository 根目錄執行下列 PowerShell 命令。會重新產生本階段的兩份 blend、四份 GLB、兩張紋理和六張 Blender 預覽。若要保留手工修模成果，先另存其來源版本。

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/blender/build.py
```

1. workshop.py 建立具 UV 的參數曲面、截面、管線和逐部件網格。材質採 Principled BSDF，固定種子的石紋與錦緞織紋先算成 PNG，使用標準 Image Texture 節點。材質以粗糙度、金屬度與局部 emission 區別；本輪沒有獨立 normal 或 AO 圖。
2. gate.py 建立三開間山門、雙層主簷、兩翼副簷、瓦壟、卷草梁、格窗、月洞、斗拱與原創山形印牌。master.py 建立開襟外袍、內袍、交領、分袖、玉佩、腰牌、束髮冠與背光環。
3. 高模先按部件保存來源，紋理已打包。網頁輸出再合併剛性網格，依材質分 primitive；標準版另套用 Decimate。BLEND 仍可單獨編修衣袖和構件。GLB 未攜帶預覽攝影機、燈光或地板。
4. glTF 內嵌 JPEG 與 PBR 屬性，Three.js 不需重建 Blender 節點。Blender 以 Cycles CPU、6 samples 與降噪輸出 720 × 720 預覽。匯出器曾提示沙箱拒絕寫入使用者擴充快取，匯出及六次算圖皆成功。
5. `npm run dev` 開啟「修仙戰略」。標準及高畫質會載入 GLB；開發版「美術比較」的兩個勾選框可分別切換山門與掌門。低畫質固定使用程序化模型。Gallery 可切換紅黑掌門。效能取樣使用開發頁 `/?profile`，自動旋轉使用 `/?profile=orbit`，讀取瀏覽器 console 的 Board sample 與 GLB ready。

## 座標與資源生命週期

一個世界單位為一個交叉點間距。來源 Z 向上、正面 −Y，匯出後 Y 向上、正面 +Z。山門資產寬約 3.77、高 2.17、深 1.13，沿用兩個 sectGates 掛點及各自縮放。底面約 −0.001。掌門左右手約在 ±0.25，冠頂約 0.79；模型腳底疊在原有高 0.085 的底座上方，血條維持 1.02。已從 GLB POSITION accessor 檢查高度、底部，另以 Blender 正側面、Gallery 和棋盤檢查朝向。紅黑轉向在棋子外層完成。

catalog 按資產與畫質選 URL。第一次有可見消費者訂閱時開始載入，棋盤兩色掌門、兩側山門及 Gallery 都使用同一套 cache。GLTFLoader 在需要時才載入；等待或失敗期間呈現原程序化外觀。每個實例複製節點樹，幾何及貼圖共用，僅陣營衣料另複製材質。取消一個訂閱不會釋放仍在使用的資源；最後一個消費者離開三秒後淘汰，釋放幾何、材質、紋理及 ImageBitmap。淘汰後才完成的非同步結果也會清理。UI 切換只改 ArtContext，遊戲規則仍由原引擎結算。

擴充下一個職業時，以相同尺規交付具原點、UV、兩檔 LOD 與具名服裝材質的 GLB，在 catalog 加入角色與兵種類型對應，於 Cultivator 的外觀掛點選擇；沿用既有底座、名牌、互動及程序化備援。若新模型使用骨架，需另外複製骨架並為各實例建立 mixer。目前的共用節點策略適用剛性資產。每增加一種職業，先測棋盤上該職業的實際數量及陰影成本。

## 網頁資產與量測

| GLB | 位元組 | 三角面 | 材質 | 內嵌色圖 | 載入至解碼完成 |
|---|---:|---:|---:|---|---:|
| [山門標準](../public/models/cultivation/gate-standard.glb) | 1,804,196 | 46,078 | 7 | 2048² JPEG × 1 | 1,178 ms |
| [山門高](../public/models/cultivation/gate-high.glb) | 3,737,964 | 119,840 | 7 | 2048² JPEG × 1 | 102 ms |
| [掌門標準](../public/models/cultivation/master-standard.glb) | 665,388 | 21,558 | 7 | 1024² JPEG × 1 | 1,166 ms |
| [掌門高](../public/models/cultivation/master-high.glb) | 1,365,848 | 51,768 | 7 | 1024² JPEG × 1 | 87 ms |

面數來自每個 GLB 的 triangle index count / 3。掌門分別超過建議上限 1,558 和 1,768 面。載入數字是同一瀏覽器工作階段的一次 localhost 實測：重載後先進標準，之後切高畫質。包含載入器啟動、排程和解碼，不含可保證的首次 GPU 上傳時間，不能據此推論高畫質下載較快。

Windows x64、Chromium 158、WebGL 2、1280 × 720、DPR 1、開發模式、正常 32 子、陰影開。採用約 3 秒取樣，平均幀時間由 1000/FPS 換算。下列是實際觀察到的樣本，未量測 p95 或實體手機。

| 場景 | 靜止 FPS（平均 ms） | 連續旋轉 FPS（平均 ms） | 完整幀 draw calls | 完整幀 triangles |
|---|---|---|---:|---:|
| 07.1B 標準歷史參考 | 60（16.67） | 60（16.67） | 188 | 248,632 |
| 新標準 | 54.2–60（18.45–16.67） | 55.1–60（18.15–16.67） | 238 | 448,492 |
| 07.1B 高畫質歷史參考 | 60（16.67） | 未記錄 | 189 | 313,987 |
| 新高畫質 | 58.3–58.9（17.15–16.98） | 60（16.67） | 239 | 904,391 |

啟動期、Vite 載入及瀏覽器快取可能影響短樣本。完整幀包括前後兩座山門、兩位掌門與陰影繪製。高畫質的全盤成本接近歷史面數的 2.9 倍。全面推廣前應先驗證更輕的棋盤 LOD、簡化投影用幾何、縮小材質槽數，並將細雕與髮束烘焙為法線／AO，再測同屏與低階 GPU。

## 實際驗收及素材容量

正常開局第 1 回合以紅方移動兩子並攻擊，黑方 GLB 掌門施放聚靈號令，結果為黑方 4 名受益、紅方造成 35 傷害。第 3 回合紅方四象困靈陣在 (3,7) 啟動；切地圖、畫質後仍啟動。另操作了展示、外觀比較、鏡頭、確認重開恢復 16 對 16。瀏覽器 Console Error 0，取樣 WebGL Error 0。載入失敗由自動化測試注入；實際對局使用正常資產。

下表連結原始檔、製作腳本和所有實際渲染。Blender 圖使用材質原色；瀏覽器圖使用遊戲內陣營染色。gate-old / gate-new 為同一鏡位截取的後方山門區域。

| 檔案 | 位元組 |
|---|---:|
| [gate.blend](../art/source/gate.blend) | 7,417,034 |
| [master.blend](../art/source/master.blend) | 1,049,444 |
| [CloudStone.png](../art/materials/CloudStone.png) | 5,789,474 |
| [FactionSilk.png](../art/materials/FactionSilk.png) | 321,934 |
| [build.py](../tools/blender/build.py) | 3,773 |
| [gate.py](../tools/blender/gate.py) | 4,381 |
| [master.py](../tools/blender/master.py) | 5,603 |
| [workshop.py](../tools/blender/workshop.py) | 5,059 |
| [blender-gate-brackets.jpg](../docs/phase071c2/blender-gate-brackets.jpg) | 102,645 |
| [blender-gate-front.jpg](../docs/phase071c2/blender-gate-front.jpg) | 61,736 |
| [blender-gate-oblique.jpg](../docs/phase071c2/blender-gate-oblique.jpg) | 66,718 |
| [blender-master-crown.jpg](../docs/phase071c2/blender-master-crown.jpg) | 64,259 |
| [blender-master-front.jpg](../docs/phase071c2/blender-master-front.jpg) | 50,796 |
| [blender-master-profile.jpg](../docs/phase071c2/blender-master-profile.jpg) | 40,292 |
| [board-high.jpg](../docs/phase071c2/board-high.jpg) | 159,535 |
| [board-oblique.jpg](../docs/phase071c2/board-oblique.jpg) | 160,092 |
| [board-procedural.jpg](../docs/phase071c2/board-procedural.jpg) | 158,639 |
| [board-standard.jpg](../docs/phase071c2/board-standard.jpg) | 159,140 |
| [formation.jpg](../docs/phase071c2/formation.jpg) | 161,778 |
| [gallery-black.jpg](../docs/phase071c2/gallery-black.jpg) | 43,779 |
| [gallery-procedural.jpg](../docs/phase071c2/gallery-procedural.jpg) | 43,892 |
| [gallery-red.jpg](../docs/phase071c2/gallery-red.jpg) | 44,751 |
| [gate-new.jpg](../docs/phase071c2/gate-new.jpg) | 6,754 |
| [gate-old.jpg](../docs/phase071c2/gate-old.jpg) | 6,739 |
| [orbit-view.jpg](../docs/phase071c2/orbit-view.jpg) | 158,229 |

## Phase 07.1C.2A 重建三檔 LOD

於專案根目錄使用本機 Blender 5.2.2 LTS 執行 `blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_lods.py`。未設定 PATH 時可使用 Blender 執行檔絕對路徑。腳本讀取原版 gate.blend 與 master.blend，另存 master-refined.blend、烘焙圖及六件網頁資產。LOD 0 保留近景幾何。較低層級移除微小裝飾、簡化幾何並將相容材質合併。每件 GLB 自帶共用投影外殼及 meshopt 壓縮資訊。

| 資產 | 可見三角面 | 投影三角面 | GLB bytes | 材質含外殼 | Base Color |
|---|---:|---:|---:|---:|---:|
| 掌門 0 | 54,328 | 619 | 610,336 | 8 | 1024² |
| 掌門 1 | 9,599 | 619 | 327,764 | 6 | 512² |
| 掌門 2 | 3,798 | 619 | 245,924 | 6 | 512² |
| 山門 0 | 119,840 | 1,200 | 1,644,228 | 8 | 2048² |
| 山門 1 | 24,000 | 1,200 | 650,932 | 8 | 1024² |
| 山門 2 | 10,799 | 1,200 | 394,992 | 8 | 512² |

Base Color 採 sRGB JPEG。LOD 1 與 2 的披肩及屋面另用第二套 UV、256² 切線空間 Normal，以及 256² 線性 ORM PNG（R 為 AO、G 為粗糙度、B 為金屬度）。法線及遮蔽以 Cycles 烘焙，粗糙度與金屬度使用材質參數。重複部件共用材質。每層以 GLB 合約測試核對三角面、投影外殼及貼圖引用，再由瀏覽器同光照比對。開發用 fixtures/lod-review.html 支援 kind=master 或 gate、lod=0 或 1，以及 close 特寫參數。

## Phase 07.1C.2B 陣法師

在 repository 根目錄執行 `blender -b --factory-startup --python-exit-code 1 -P tools/blender/build_advisor.py`。Blender 5.2.2 LTS 依 advisor.py 的參數生成分件可編輯的 art/source/advisor.blend（683,057 bytes）、三個 meshopt GLB、烘焙圖與四張 Cycles 檢視圖。重建會覆寫這些生成物。布料共用 512² sRGB 色圖，棋盤兩層使用 256² 非色彩切線法線與 ORM 圖。符籙與卦象共用材質，靈石使用 emissive。

| LOD | 可見三角面 | 投影三角面 | GLB bytes |
|---|---:|---:|---:|
| 0 | 43,616 | 679 | 516,364 |
| 1 | 9,999 | 679 | 375,024 |
| 2 | 3,899 | 679 | 302,360 |

四個 GLB 節點為 Scholar、DivinationWheel、PaperSeals、ShadowProxy。陣盤原點置於軸心，可獨立旋轉。數據取自實際 GLB 索引，不含遊戲另畫的共用底座與名牌。

## Phase 07.1C.2C 材質批次與散修

從專案根目錄執行 `blender -b --factory-startup --python-exit-code 1 -P tools/blender/build_wanderer.py`。腳本重建 art/source/wanderer.blend（888,599 bytes）、圖集、三個 GLB 與四張 Cycles 檢視圖。陣法師可在 build_advisor.py 後傳入 `-- --web-only` 重建網頁資產；build_lods.py 的 `-- --master-only` 只更新掌門網頁資產。原掌門與陣法師的高精度來源保留。

散修使用 512² 布料色圖（91,233 bytes），另有共用的 6 × 1 線性粗糙度與金屬度圖（265 bytes）。棋盤兩層另外烘焙 256² 切線法線（29,095 bytes）與 256² ORM（44,922 bytes）。色圖與資料圖分開取樣。竹帽、草鞋、木劍、葫蘆、膚色與繫繩的底色以頂點色入批。雙方共用相同 GLB。編織、木劍尖端及分衩剪影留在幾何中。

| LOD | 散修可見面數 | 陰影外殼面數 | GLB bytes | 網格／primitive／材質數（含外殼） |
|---|---:|---:|---:|---:|
| 0 | 40,999 | 494 | 508,960 | 2／4／4 |
| 1 | 6,499 | 494 | 294,000 | 2／5／5 |
| 2 | 2,349 | 494 | 234,980 | 2／5／5 |

掌門 LOD 0/1/2 分別為 610,336／325,472／243,664 bytes，陣法師為 522,660／369,608／294,748 bytes。陣法師近景較舊版多 6,296 bytes，棋盤 LOD 1 少 5,416 bytes。所有 GLB 的前後材質名、透明模式、每個網格的 primitive、面數及貼圖大小均可逐項查閱。[GLB 清單](phase071c2c/assets.json)

## Phase 07.1C.2D 共用棋子渲染與劍修

在專案根目錄使用既有 Blender 5.2 執行 `blender --background --python tools/blender/build_sword.py`。造型在 `tools/blender/sword_artist.py`，編輯用原檔 `art/source/sword.blend` 為 706,712 bytes。分片衣襬、肩袖、髮束、劍匣及手持劍合入 SwordBody；LeftFlight 與 RightFlight 各自以劍柄為樞紐。ShadowProxy 只投影。每一檔均含 690 面陰影外殼。

| LOD | 用途 | 可見面 | GLB bytes |
|---|---|---:|---:|
| 0 | Gallery／特寫 | 37,816 | 489,120 |
| 1 | 棋盤 | 8,550 | 332,720 |
| 2 | 低畫質／遠景 | 2,848 | 260,308 |

BladeSilk 為 512²、93,792 bytes。LOD 1/2 的 UV1 法線和 ORM 各為 256²、34,194 和 39,073 bytes，已嵌入 GLB。每檔共用 SurfaceResponse，陣營差異由快取材質套色。標準畫質劍修單一 GLB 冷載入傳輸 10 ms、解析 28 ms，量測來自本機 Vite。

[Blender 正面](phase071c2d/blender-front.jpg) · [側面](phase071c2d/blender-side.jpg) · [背面](phase071c2d/blender-back.jpg) · [衣髮細節](phase071c2d/blender-brocade.jpg) · [劍匣與飛劍](phase071c2d/blender-case.jpg)。

## Phase 07.1C.2E 遁修資產清單

可編輯來源為 `art/source/rider.blend`（951,424 bytes），造型由 `tools/blender/wind_rider.py` 定義。在專案根目錄使用既有 Blender 5.2 執行 `blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/blender/build_rider.py` 可重建來源、烘焙圖、GLB 及六個工作室角度。重建會寫入既有資產路徑，本次保存前僅讀取原檔與 GLB 核對。

| 網頁資產 | 可見三角面 | 陰影代理三角面 | GLB bytes |
|---|---:|---:|---:|
| rider-0 · 展示／特寫 | 38,456 | 600 | 506,696 |
| rider-1 · 標準棋盤 | 7,298 | 600 | 304,484 |
| rider-2 · 低畫質／遠景 | 2,417 | 600 | 226,380 |

三檔均位於 `public/models/cultivation/lod/`。WindSilk 為 512 × 512（80,723 bytes）；LOD 1、2 使用第二組 UV 的 256 × 256 切線法線（26,545 bytes）及 ORM（39,809 bytes）。材質嵌入 GLB。Blender 原檔內的 WindSilk 已封裝，檢查時沒有連結外部素材庫或內嵌文字腳本。[站姿](phase071c2e/blender-stance.jpg) · [飛劍](phase071c2e/blender-blade.jpg)

## Art01 離線母模

使用 Blender 5.2.2 從專案根目錄依序以 --background --factory-startup --disable-autoexec -P 執行 tools/blender/art01/build.py 與 tools/blender/art01_1/build.py。第一版需要本機忽略的官方人體網格；第二版由第一版母模衍生。兩版成品位於 art/source/art01/，均屬離線美術比較用。署名及來源見[第三方資產](THIRD_PARTY_ASSETS.md)。
