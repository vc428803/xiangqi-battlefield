# 台灣界域地理資料

本版資料於 2026-11-29 在專案內處理。遊戲離線讀取衍生網格與名錄。圖中的宗門、旗幟和村落為虛構圖層。

| 成品 | 來源與版本 | 授權與處理 |
|---|---|---|
| 山峰 | [Geofabrik 台灣 OSM 快照，261127](https://download.geofabrik.de/asia/taiwan/taiwan-261127.osm.pbf)，328,974,240 bytes，SHA-256 `02542f3fadea3d0d466b42af0e89455e14cc84ac3c190ab6d9082773621858d2` | © OpenStreetMap contributors，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。可商用與再散布，公開使用衍生資料庫須署名並按相同授權提供。情報欄底部可下載完整衍生 JSON。 |
| 海岸與行政區 | 內政部國土測繪中心直轄市、縣（市）界線 1140318，使用[轉製版 v1/2026-08-07.1](https://geo.maderaojen.me/datasets/tw-counties/releases/v1/2026-08-07.1/data.geojson)。[政府資料目錄](https://data.gov.tw/dataset/7442) | [政府資料開放授權條款第 1 版](https://data.gov.tw/license)，允許署名之商用及再利用。來源 TWD97 經緯度，使用轉製 GeoJSON 經緯度。外環光柵化為 30,849 bytes 海陸遮罩，點在多邊形內或距邊界 0.0006 度內的縣市均列入；為地圖尺度近似。 |
| 高程 | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)，Mapzen/Tilezen Terrarium z9，美國地質調查局 SRTM/GMTED2010、NOAA ETOPO1。SRTM 主要測於 2000 年；合成瓦片沒有逐像元測繪年份。 | 使用台灣範圍的全球公開高程來源。[供應者署名及權利說明](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。來源 XYZ Web Mercator。SRTM 高程通常相對 EGM96，混成產品並未保證每像元採同一基準。保留整數公尺，未轉換為 TWVD2001。 |
| 山脈 | 對應 OSM 的 Wikidata QID，以 [P4552](https://www.wikidata.org/wiki/Property:P4552) 查得 51 筆可映射山脈聲明 | [Wikidata 結構化資料 CC0](https://www.wikidata.org/wiki/Wikidata:Licensing)。其餘有明確群峰名或已辨識的代表峰使用明列的名稱對照，其餘標示待查證。 |

**排序口徑。** 在指定台灣範圍取 OSM `natural=peak`、具名、含中文且有可解析 `ele` 的點（4,545 筆候選），保留具名副峰；同名且相距小於 0.002 度的點去重，海拔遞減，平手按固定位點 ID 排序。取前 100 筆，另列七星山、大塔山、新港山及北大武山。第 100 筆畢祿山為 3,369.9 公尺。OSM 各點海拔的測量年代、地垂基準及獨立峰認定未必一致。「本版名錄排名」只主張此快照及篩選條件的結果。北大武山採當版點標示的 3,089.1 公尺。地形網格的像元均值不能取代點位海拔。每個情報頁提供原始點連結。

**重建。** 將固定版 PBF 存於忽略目錄 `.local-ai/world/taiwan-261127.osm.pbf`，執行 `node tools/world/peaks.mjs` 核對雜湊並抽取點；以已有 NumPy 及 Pillow 的 Python 執行 `tools/world/build_geography.py`、`tools/world/ranges.py`。後兩者讀取公開來源並快取在同目錄。DEM 385 × 641，西東 120–122.05°、北南 25.36–21.85°，間距約 0.54–0.61 公里，儲存 little-endian Int16，493,570 bytes。原始 PBF、縣界及 DEM 圖磚均不隨遊戲發布。
