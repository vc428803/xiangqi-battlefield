# 戰場架構

仙域象棋由 `src/game/online/xiangqi.ts` 提供純規則。單機演武在本機呼叫同一引擎。SQLite 私人房與 PostgreSQL 山峰戰在原交易中驗證玩家、期限、版本、著手及冪等鍵。資料列與畫面都依戰局版本選擇規則。Migration 007 為已抽選但尚未走第一手的舊山峰局保留舊版本，新列預設採象棋。部署須協調 worker 與 migration，避免舊 worker 處理已標記為象棋的新局。

Migration 008 僅擴充版本約束並將新列預設切至 `xiangqi-capture-v1`。尚未走第一手的對局依資料列版本初始化，已落子的對局依保存快照恢復。吃掉掌門時，擊敗者占位、棋局終態與個人勝者在同一交易保存；私人房仍使用獨立 SQLite。

線上象棋使用全視窗對局版面，操作列與著手資訊位於 Canvas 外。初始取景依 Canvas 寬高比、視野與棋盤邊界決定；觸控旋轉或縮放時會抑制落子。前端送交棋子 ID 與目標座標，權威快照同時反映吃子及占位。

Phase 10.1 將玩家 Auth、profile 與宗門關係接到世界地圖導覽；本機戰場與正式領地資料分離。PostgreSQL 以 RLS、欄位授權及唯一索引控制寫入。[後端架構](BACKEND_ARCHITECTURE.md) · [資料表](DATABASE_SCHEMA.md) · [安全模型](SECURITY_MODEL.md)

世界地圖的島嶼底圖、區域分塊與山頂分塊使用同一經緯度投影。地形資產由離線工具裁切，領地對局只使用既有領地識別及戰鬥入口。[分塊與錨點架構](WORLD_MAP_ARCHITECTURE.md)

## Phase 09.1 台灣修真界域圖

世界地圖與戰棋採獨立延遲載入路由。地理網格、選峰與相機不依賴對局狀態，領地測試戰重用現有修仙棋盤。[世界地圖架構](WORLD_MAP_ARCHITECTURE.md) · [宗門與領地](SECT_TERRITORY_SPEC.md)

## Phase 07.1C.2 外觀資產

App 持有美術開關與畫質；Canvas 內 ArtContext 供 Realm 和 Cultivator 選取 GLB。useAsset 透過 useSyncExternalStore 訂閱 URL 快取，AssetModel 負責實例化與陣營衣色。棋盤與 Gallery 皆使用原 PieceModel，保留程序化備援。Blender 原件、網頁輸出與遊戲狀態分開管理。[製作與生命週期](ASSET_PIPELINE.md)

## Phase 07.1B 仙域場景

Battlefield 依規則模式與視覺地圖選擇地表。只有修仙戰略搭配 Battlefield 時掛載 realm/Realm。畫質由 App 持有，與 Zustand 對局狀態分開。realm/quality 集中定義畫質與視覺橋面弧度，橋位取自既有地形資料。

realm/Island 與 Courtyard 建立島體和雙岸地表，Bridges 與 Waterways 共用河界，Palaces 與 SectArchitecture 建立宗門。Trees、Gardens、Peaks 及 Cascades 管理植被、崖景及瀑布。masonry 合併靜態幾何，patina 提供表面細節，Atmosphere 與 Lighting 管理背景與光影。渲染模組讀取棋盤與地形資料，畫質切換只重建對應的視覺資源。[材質與效能](ART_DIRECTION.md)

## Phase 07.1A 修士模型與狀態

棋盤和 Gallery 皆經過 PieceModel。它由棋型及規則模式選擇 ClassicPiece、軍事雕塑或 Cultivator。cultivatorKit 延用 sculptKit 的頂點上色與幾何合併，提供臉、髮髻、衣領、袍裙、鑲邊寬袖、分節手臂、劍及玉座。cultivatorModels 的七個配方決定姿態、剪影及法器。武器、衣褶與金屬紋路都是實際幾何。

CultivatorStudio 以職業和陣營為鍵，在 Canvas 內共用幾何、頂點色材質和職業銘牌材質，隨 Canvas 生命週期釋放。靜態人物與底座合併，遁修將底座獨立以供御劍浮動。待機物件共用一次 useFrame 和同一時間取樣。Gallery 的標籤使用面向鏡頭的貼圖 Sprite。

status.ts 讀取已啟動陣法、共享冷卻及 RESOLVING 已公開的支援結果。skillMarkers.ts 沿用己方部署預演；兩段衝鋒只用選取者本輪的臨時落點。Rune 是不可攔截點擊的呈現層，部署仍走原有控制器。

## Phase 07.1 修仙規則

`Match.rules` 與 `Match.formations` 隨對局保存。App 的地圖、模型與 Gallery 屬於展示狀態。`cultivation/classes.ts` 映射名稱與描述，`formations.ts` 驗證中心、原參與者及減益。`round.ts` 在移動後和傷害後各驗陣一次，`skillResolution.ts` 統一計算含地形、支援、陣法的有效能力。`FormationPanel` 與 `FormationEffects` 各自負責部署及視覺呈現。獨立驗收頁 `/fixtures/formation.html?profile` 僅在開發伺服器使用。

Phase 05.5 由 `match/config.ts` 集中對局參數。部署預估只呼叫 adjudicateOrders。正式 resolveRound 在雙方鎖定後依序處理指令、橋權與得分、戰績及歷史，最後由 decideVictory 讀取最終存活盤面與統計。records.ts 對照傷害前後 HP 記錄各陣營實損。勝負 reason 保存觸發條件，criterion 保存分出高下或平手的比較項目。

Match.result 在 RESOLVING 時已固定。動畫完成回呼檢查起始時間與階段後才切換至 GAME_OVER；非終局則進入 ROUND_COMPLETE。地圖、Gallery、說明與結算介面的開關均獨立於 Match。歷史僅在記憶體保留。

Phase 05.4 的 `terrain/strategy.ts` 定義主要地形、雙橋、河界與馬腿折線。裝飾地圖與 TerrainOverlay 取用同一份橋位。區域色塊與橋頭框合併成一張透明紋理，旗幟僅讀取已結算的控制權。切換視覺模式只更換底圖。

movementError 同時服務部署、目的地與衝鋒。hitList 由移動後各單位位置取用地形攻防，套用技能後逐目標計傷。preview.ts 使用規則引擎預演己方已知指令，先濾除另一方指令。scoreObjectives 在 combat 回傳最終存活盤面後更新 Match.strategy，包含累積分、最近一輪得分、橋位控制、變更紀錄與已計分回合。動畫迴圈只讀資料。

Phase 05.3 的 `commands/skills.ts` 集中技能參數、目標類型與部署／結算驗證，`skillResolution.ts` 以技能 ID 對應處理器。round.ts 將 MOVE 與衝鋒納入同一次目的地碰撞判定。combat.ts 先收集支援效果，再以同一份移動後快照計算每次命中。各效果集合僅存在於本次呼叫。Match 以棋子 ID 保存下次可用回合，Result 分別保存移動結果、受益者及逐目標傷害。

SkillPanel 以同一套規則預覽技能。SkillEffects 與 CombatEffects 讀取結果播放動畫。開發入口 `fixtures/skills.html` 載入獨立測試盤。正式入口沒有測試盤控制項。

Phase 05.2 的 unitStats.ts 統一提供最大 HP、攻防與傷害公式。對局單位保存現有 HP 和存活旗標。round.ts 處理 MOVE／ATTACK 的共用指令額度、快照驗證與移動；combat.ts 只讀移動後快照，重新驗證敵軍 ID 並彙總傷害，再建立陣亡狀態。CombatEffects 與 CombatLabel 依預算好的結果呈現移動後攻擊、血條與消失效果。fixtures/combat.html 是獨立 Vite 驗收入口，正式入口與重新開局維持 32 枚滿血單位。

commands/movement.ts 集中定義七兵種策略、共用阻擋與目的地驗證。commands/round.ts 定義純資料 Match、MoveOrder 與純狀態轉換。部署只更新 orders，因此 pieces 就是回合起始快照；resolveRound 先驗證全體指令，再判重疊目的地，最後一次產生新棋盤。這兩個模組不依賴渲染器。

Zustand 持有 match、交接與動畫起始時間。CommandPanel 控制部署／提交／下一回合，OrderMarkers 將同一策略的合法目標投影到場景。Battlefield 只對成功移動插值；RESOLVING 階段已持有最終棋位。動畫與結束計時共用 monotonic 時間，背景分頁恢復後以經過時間對齊。地圖、棋型及 Gallery 使用獨立的展示狀態。

Phase 04 的地圖選擇是 App 的視覺狀態。Battlefield 切換 Surface 或 Terrain，持續使用同一個 Unit 清單與 Zustand 選取 ID。terrain/map.ts 集中管理地圖尺寸、河槽、橋位、城防與固定種子的植被配置；Ground.tsx 以 toWorld 對齊草地紋理、交叉點與九宮。Terrain.tsx 以五組 InstancedMesh 共用裝飾幾何，獨立水面材質逐幀更新時間。卸載時由 R3F 釋放宣告式場景資源，兩岸 CanvasTexture 另外透過 effect 清理。

棋盤與兵種展示共用 PieceModel。立體模式透過 sculpt.ts 的七個具名兵種配方使用 sculptKit.ts 的幾何與裝備工具。每顆棋子將雕塑部件合併為一個具有頂點色的網格，底座與字牌另行繪製。同型同陣營的多顆棋子目前各自持有幾何。傳統模式使用 Phase 02 的 ClassicPiece。展示頁只傳入兵種與陣營，沒有開局位置或選取狀態的相依性。

- `src/game/board.ts` 定義棋盤尺寸及 90 個整數交叉點。世界原點位於河心，欄向右增加（+X），列往紅方增加（+Z），棋盤表面為 Y=0。反向轉換取最近交叉點，超出半格邊界回傳 null。
- `pieces.ts` 管理陣營、兵種、名稱與開局配置。開局僅提供初始資料。
- `Surface.tsx` 以相同座標轉換繪製格線、河界、九宮與開發用座標。
- `Battlefield.tsx` 將棋子定位於交叉點並處理點選；Zustand 保存選取 ID，HUD 依 ID 讀取資料。
- `PieceModel.tsx` 只負責外觀。新模型沿用棋子位置為局部原點、底部 Y=0 的約定即可替換。中文字標示由瀏覽器本機字型產生。

## Phase 07.1C.2A 資產細節與投影

DetailProvider 依鏡頭至場景中心距離及畫質選擇 GLB。低畫質固定 LOD 2，標準使用 1 或 2，高畫質可進入 0；Gallery 固定 0。近距進入與離開門檻為 7、9 世界單位，遠距為 25、21。載入下一層期間維持目前實例。各實例共用快取幾何與貼圖，陣營材質獨立。載入失敗或關閉 Blender 模型時使用原程序化模型。

可見模型接收陰影，ShadowProxy 專供方向光深度繪製，排除一般鏡頭及點選。開發用 passSample 依實際 renderer 繪製計數區分主畫面、shadow map 與額外 pass。GPU 各 pass 的毫秒耗時尚未量測。此設定屬渲染狀態，不寫入對局。

## Phase 07.1C.2B 陣法師

正式棋盤與 Gallery 共用修仙 ADVISOR 外觀。DetailProvider 提供細節級別；載入中、失敗與開發比較切換均交給既有 useAsset 流程。陣營底座獨立於可替換人物網格。紅黑實例共用幾何及貼圖，染色衣料與靈石材質各自複製及釋放。

棋盤只將存活棋子的 ID 與已公開 ACTIVE 陣法的 casterId 比對。advisorPose 由這個布林值控制符籙高度與靈石亮度；Gallery 使用待機外觀，破陣即回復。顯示層沒有讀取部署指令，也沒有寫入對局。

## Phase 07.1C.2C 材質批次與散修

同一角色內，未貼衣料圖的中小部件以頂點色搭配一張共用表面參數圖合併。陣法師保留人體、陣盤、符籙及陰影四個 GLB mesh，陣盤的靈石仍有獨立的實例材質；符籙平移與陣盤轉動沿用各自節點。標準陣法師的身體由 8 降為 3 個 primitive，陣盤 4 → 2，符籙 2 → 1，陰影維持 1。每名省 8 calls，四名共省 32。標準掌門將小面積玉色納入頂點色批次，身體由 5 降至 4，兩名共省 2。Gallery 掌門保留原有獨立玉石 PBR。這些 GLB 均為不透明材質，角色常駐成本來自不同行為節點與材質分組。陣法和護盾的透明效果只在對應狀態繪製。

固定染色材質依來源與陣營快取，隨來源材質釋放。不同陣營不會增加單個棋子內的 material group。每名棋子獨立持有 Object3D，幾何、貼圖及同陣營固定染色可共用。這保留現有選取、位移、攻擊、受擊、陣亡及陣眼的變換階層。散修小幅待機傾身，凝氣護體在既有成功技能事件內顯示護罩與窄光環。測試盤 fixtures/wanderer.html 僅用於開發驗收。

## Phase 07.1C.2D 共用棋子渲染與劍修

修仙立體棋盤以 PieceBatch 註冊每名棋子的視覺錨點。移動與受擊動畫更新後，BoardInstances 同步兩組陣營底座、一組 14 格有效銘牌的圖集及一組鏡頭朝向的 HP 條。角色退場後重新填滿有效實例，點選以同一幀的陣營索引表尋回棋子 ID，並再次查核存活。每個 HP 實例持有獨立比例，編排及點選都不寫入規則狀態。Gallery 沿用獨立底座。選取、冷卻、增減益與陣眼按需繪製，每個可見符號一個 draw，平面、材質與紋理由棋盤資源池共用。

劍修沿用資產註冊、距離 LOD、快取、獨立姿態實例與程序化備援。飛劍僅讀取已結算的破罡劍訣及動畫時鐘。開發取樣器在既有主繪製與 shadow pass 計數，不額外渲染。CPU 時間為 renderer.render 同步呼叫的經過時間，並非 GPU 執行時間。

## Phase 07.1C.2E 御劍表現

修仙模式將 HORSE 映射至 rider 資產，棋盤與 Gallery 共用註冊、LOD、幾何及貼圖快取，分別保有角色場景實例及陣營染色。關閉 Blender 遁修或載入失敗時使用原程序化造型。人物、足下飛劍、衣襬與髮束分別使用 WindRider、CloudSword、FlyingHem、WindLocks 節點。SpiritAnchor、TrailAnchor 與 ImpactAnchor 為未來特效預留，沒有繪製成本。

`riderPose.ts` 讀取已結算的 CAVALRY_CHARGE 結果，區分碰撞停留、抵達後落空、抵達並命中。待機懸浮與傾身只作用於複製的模型；棋子位移、底座、血條和選取仍沿用既有邏輯與批次錨點。獨立測試盤 `fixtures/rider.html` 僅用於開發驗收，正式建置只有遊戲入口。

## 世界地圖與真人對戰

玩家以同一個 Google Session 由 localhost:5173 切換地圖、宗門、單機演武、私人房與山峰戰。兩個真人模式都依後端驗證的永久 Player ID 限制席位、棋局與戰績讀取。山峰報名保留五座主峰保護及每山每日十場的資料庫上限。一般開發與發行模式維持報名關閉。

遊戲資料庫的切換單位是本機既有驗收叢集。切換後，5173 內的私人與山峰 WebSocket 各自檢查參戰資格，共用 PostgreSQL pool、現有象棋引擎與結算函式。私人房使用 dao_game schema，山峰沿用 dao_peak，個人戰績用 player_results 檢視按對戰模式及永久玩家 ID 查詢。兩個模式的指令冪等鍵、行動時限與正式名額各自管理。客戶端顯示倒數，伺服器保存及執行截止時間。

遊戲主機直接處理戰績 HTTP 請求及對局 WebSocket。舊版 5176 代理與獨立啟動指令已移除。只有選定本機統一 PostgreSQL 並開啟開發驗收模式，5173 才提供山峰報名與對局。切換前環境僅能讀取本機私人戰績；已驗證玩家查詢山峰戰績會收到 HTTP 503。完整操作、結算資料表及驗收狀態見[本機資料庫交接](DATABASE_CUTOVER.md)與[個人論道戰績](PLAYER_RECORDS.md)。
