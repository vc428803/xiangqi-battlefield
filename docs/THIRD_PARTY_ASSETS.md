# 第三方美術資產

## Blender Studio · Free Male Base Mesh

2026-11-28 自官方教材的免費附件下載。原檔保存在 `art/third-party/blender-studio/realistic_human_base.blend`，Git 忽略此路徑。

| 欄位 | 紀錄 |
|---|---|
| 出處 | Blender Studio，Project Heist。官方教材列作者 Julien Kaspar。附件和匯入的人體網格均未另列個別網格作者或獨立版權持有人。 |
| 授權 | 附件項目連結至 Creative Commons Attribution 4.0 International。 |
| 來源與版本 | [官方教材與附件](https://studio.blender.org/training/realistic-human-research/use-of-base-meshes/)，Blender 3.4 檔案 |
| 官方下載路徑 | [Blender Studio HTTPS 端點](https://studio.blender.org/download-source/files/eb/ebd2128a8f2d5c7e625f6ed6ffb32ebf/ebd2128a8f2d5c7e625f6ed6ffb32ebf.blend)，重新導向同一網域的 /files/ 路徑 |
| 原始大小 | 15,652,956 bytes |
| SHA-256 | `1d9d2a6070acd6a3d0d9b676af816001310fb0f6128d07a3ab3e0318c7fdd981` |
| 安全檢查 | Blender 5.2.2 使用 `--factory-startup --disable-autoexec` 讀取。內含人體、兩眼、文字資料與舊驅動器。製作腳本在新場景複製人體頂點與面，排除原檔腳本、驅動器和材質。 |
| 衍生作品 | `art/source/art01/sect-master.blend`。調整臉部、膚色、姿態與骨架，另製眼部、髮冠、服裝、飾件、底座及攝影棚。 |
| Art01.1 衍生作品 | `art/source/art01/sect-master-v2.blend`，由第一版另存。人體新增可調整的臉部與手部形態鍵，更新肩肘骨架姿態、皮膚與眼部，另製髮束、肩袖與袍襬塑形。沿用上列來源、署名及 CC BY 4.0。 |

發布衍生作品時請隨附署名「Human base mesh — Blender Studio, Project Heist. Course by Julien Kaspar. Adapted for Dao Battlefield」，並保留來源、授權連結、已提供的權利聲明及修改說明。CC BY 4.0 允許重製及改作，包括商業用途，須合理署名、標示修改，且不得暗示背書或施加額外授權限制。[完整授權](https://creativecommons.org/licenses/by/4.0/)

## Art03 掌門混合式母模

Art03 沿用 Art01.1 已署名的 Blender Studio 人體拓撲，新增臉部形態鍵、眉鬚及膚色調整、衣片裁製、局部避碰、頭髮、玉佩及刺繡。兩個 Blender 版本均在場景內保留原作者及修改紀錄。可保存的 portable 版只內嵌專案原創花紋。私人驗收版另內嵌從 ImageGen 近照分離出的局部皮膚明暗殘差，與原始設定圖及渲染一併留在本機。兩版皆未使用 Hunyuan 或 TripoSR 生成幾何。

Art03.1 第六版沿用上述 CC BY 4.0 人體及署名。新增眼瞼與注視方向修整、曲線髮鬚及布料解算形態鍵。可攜版由第五版可攜檔獨立建立，僅封裝專案原創提花。
Art03.3 的三檔掌門 GLB 及驗收截圖均取自第六版可攜母模。衍生修改包括分部件網格簡化、依原始導引線重建髮束、烘焙材質圖集、分區陰影代理及陣營染色。人體署名與 CC BY 4.0 條件沿用上列紀錄。輸出與重建方式見 [Art03.3](art03_3/README.md)。
