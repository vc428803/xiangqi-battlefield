import { useEffect, useMemo } from 'react'
import { makeTexture } from './texture'
import { board, depth, positions, toWorld, width } from './board'


function drawBoard(debug: boolean) {
  const scale = 128
  return makeTexture(Math.round(width*scale), Math.round(depth*scale), ctx => {
    ctx.scale(scale,scale)
    ctx.translate(width/2,depth/2)
    ctx.fillStyle = '#bc945e'
    ctx.fillRect(-width/2,-depth/2,width,depth)
    function point(c: number,r: number): [number,number] {
      const [x,,z] = toWorld({column:c,row:r})
      return [x,z]
    }
    const [,bank] = point(0,4)
    ctx.fillStyle = '#748776'
    ctx.fillRect(point(0,0)[0],bank,8*board.spacing,board.spacing)
    ctx.strokeStyle = '#543a22'
    ctx.lineWidth = 0.022
    ctx.beginPath()
    function line(c: number,r: number,d: number,s: number) {
      ctx.moveTo(...point(c,r))
      ctx.lineTo(...point(d,s))
    }
    for(let r=0;r<board.rows;r++) line(0,r,8,r)
    for(let c=0;c<board.columns;c++) {
      line(c,0,c,4)
      line(c,5,c,9)
    }
    line(0,4,0,5)
    line(8,4,8,5)
    for(const r of [0,7]) {
      line(3,r,5,r+2)
      line(5,r,3,r+2)
    }
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff0d1'
    ctx.font = 'bold 0.42px serif'
    ctx.fillText('楚 河', ...point(2,4.5))
    ctx.fillText('漢 界', ...point(6,4.5))
    if(debug) {
      ctx.font = 'bold 0.15px monospace'
      ctx.fillStyle = '#342317'
      for(const p of positions) {
        const [x,z] = point(p.column,p.row)
        ctx.fillText([p.column,p.row].join(','),x+0.35,z+0.41)
      }
    }
  })
}

export function Surface({debug}: {debug: boolean}) {
  const map = useMemo(() => drawBoard(debug),[debug])
  useEffect(() => () => map.dispose(),[map])
  return <group>
    <mesh position={[0,-board.thickness/2,0]} receiveShadow>
      <boxGeometry args={[width,board.thickness,depth]}/>
      <meshStandardMaterial color="#8c653e"/>
    </mesh>
    <mesh position={[0,0.001,0]} rotation={[-Math.PI/2,0,0]} receiveShadow>
      <planeGeometry args={[width,depth]}/>
      <meshStandardMaterial key={map?.uuid} map={map}/>
    </mesh>
  </group>
}
