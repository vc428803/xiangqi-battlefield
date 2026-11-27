# Xiangqi Battlefield

Phase 02 提供 9 欄 × 10 列的 3D 棋盤及紅黑雙方 32 顆開局棋子。點選棋子可查看名稱、陣營與（欄，列）。移動與戰鬥機制仍待設計。

## 開發環境

- Node.js 24.14.0
- npm 11.9.0

## 開始使用

```bash
npm install
npm run dev
```

## 品質檢查

```bash
npm run lint
npm test
npm run build
```

## 操作

- 拖曳：旋轉鏡頭
- 滾輪或觸控縮放：拉近、拉遠
- 點擊棋子：切換選取狀態
- 點擊空白：取消選取
- 「座標」切換交叉點標示，「恢復鏡頭」回到預設視角。

