import { Environment, OrbitControls, RoundedBox, Text } from '@react-three/drei'
import { useGameStore } from '../store/gameStore'
import type { ThreeEvent } from '@react-three/fiber'

interface UnitProps {
  id: string
  label: string
  camp: 'red' | 'black'
  position: [number, number, number]
}

const units: readonly UnitProps[] = [
  { id: 'red-general', label: '帥', camp: 'red', position: [0, 0.5, 3.2] },
  { id: 'red-horse', label: '傌', camp: 'red', position: [-2.4, 0.5, 2.4] },
  { id: 'red-cannon', label: '炮', camp: 'red', position: [2.4, 0.5, 1.6] },
  { id: 'black-general', label: '將', camp: 'black', position: [0, 0.5, -3.2] },
  { id: 'black-horse', label: '馬', camp: 'black', position: [2.4, 0.5, -2.4] },
  { id: 'black-cannon', label: '砲', camp: 'black', position: [-2.4, 0.5, -1.6] },
]

function Unit({ id, label, camp, position }: UnitProps) {
  const selected = useGameStore((state) => state.selectedUnitId === id)
  const selectUnit = useGameStore((state) => state.selectUnit)
  const mainColor = camp === 'red' ? '#8d2f25' : '#202523'
  const accentColor = camp === 'red' ? '#efb86b' : '#b7c0a8'

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    selectUnit(id)
  }

  return (
    <group position={position} onClick={handleClick}>
      {selected && (
        <mesh position={[0, -0.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.62, 0.75, 48]} />
          <meshBasicMaterial color="#f4c477" transparent opacity={0.85} />
        </mesh>
      )}
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[0.54, 0.66, 0.42, 48]} />
        <meshStandardMaterial color={mainColor} roughness={0.58} metalness={0.18} />
      </mesh>
      <mesh position={[0, 0.23, 0]} castShadow>
        <cylinderGeometry args={[0.44, 0.5, 0.09, 48]} />
        <meshStandardMaterial color={accentColor} roughness={0.72} />
      </mesh>
      <Text
        position={[0, 0.29, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.38}
        color={mainColor}
        anchorX="center"
        anchorY="middle"
      >
        {label}
      </Text>
    </group>
  )
}

function Board() {
  const lines = []

  for (let column = -4; column <= 4; column += 1) {
    lines.push(
      <mesh key={`column-${column}`} position={[column * 0.8, 0.035, 0]}>
        <boxGeometry args={[0.025, 0.025, 7.2]} />
        <meshStandardMaterial color="#443321" />
      </mesh>,
    )
  }

  for (let row = -4; row <= 4; row += 1) {
    lines.push(
      <mesh key={`row-${row}`} position={[0, 0.036, row * 0.8]}>
        <boxGeometry args={[6.4, 0.025, 0.025]} />
        <meshStandardMaterial color="#443321" />
      </mesh>,
    )
  }

  return (
    <group>
      <RoundedBox args={[7.6, 0.5, 8.8]} radius={0.18} smoothness={4} receiveShadow>
        <meshStandardMaterial color="#b99058" roughness={0.88} />
      </RoundedBox>
      <group position={[0, 0.27, 0]}>{lines}</group>
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[7.05, 0.035, 0.72]} />
        <meshStandardMaterial color="#6a7b69" roughness={0.85} />
      </mesh>
      <Text
        position={[0, 0.36, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.38}
        letterSpacing={0.45}
        color="#e2d4b8"
      >
        楚河 · 漢界
      </Text>
    </group>
  )
}

export function Battlefield() {
  const clearSelection = useGameStore((state) => state.clearSelection)

  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight
        castShadow
        intensity={2.4}
        position={[7, 12, 5]}
        shadow-mapSize={[1024, 1024]}
      />
      <group onPointerMissed={clearSelection}>
        <Board />
        {units.map((unit) => (
          <Unit key={unit.id} {...unit} />
        ))}
      </group>
      <mesh position={[0, -0.45, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#171a15" roughness={1} />
      </mesh>
      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={9}
        maxDistance={22}
        minPolarAngle={0.45}
        maxPolarAngle={1.35}
        target={[0, 0, 0]}
      />
      <Environment preset="sunset" environmentIntensity={0.35} />
    </>
  )
}

