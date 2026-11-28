import {balance} from '../commands/skills'
import {terrainStats} from '../terrain/strategy'
import {matchConfig as config} from './config'

export function GameGuide(){
  return <><h3>部署與交接</h3><p>雙方各有 {config.startingUnits} 枚棋子。紅方先部署並提交，交給黑方。每方每輪最多 {config.ordersPerSide} 道，每子選移動、攻擊或專屬技能其一，也可待命。雙方提交後才公開指令。</p>
    <h3>同步作戰</h3><p>先移動，同一目的地的移動全部取消。接著套用支援效果、重驗攻擊並同步扣除 HP。HP 歸零的棋子陣亡，同輪仍能完成有效攻擊。技能使用後冷卻 {balance.cooldown} 個完整回合。</p>
    <h3>渡河與地形</h3><p>渡河走橋，兵卒可在己方河岸橫移。森林 DEF +{terrainStats.FOREST.defense}，高地 ATK +{terrainStats.HIGHLAND.attack}、DEF +{terrainStats.HIGHLAND.defense}，城池 DEF +{terrainStats.FORTRESS.defense}。每輪結算後，單方控制一座橋得 {config.bridgePoints} 分。</p>
    <h3>如何獲勝</h3><ol><li>擊敗敵方將帥。雙將同亡則平局。</li><li>累積 {config.scoreTarget} 分。雙方同輪達標，比較積分、存活兵力、剩餘總 HP。</li><li>第 {config.roundLimit} 回合結束依相同順序比較。完全相同則平局。</li></ol></>
}
