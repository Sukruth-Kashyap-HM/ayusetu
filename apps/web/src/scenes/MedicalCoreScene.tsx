import * as React from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { clamp } from '@/lib/utils'

interface SceneProps {
  progressRef: React.MutableRefObject<number>
  isMobile: boolean
  isDark: boolean
  onContextLost: () => void
}

/** Sample a clean P-QRS-T ECG wave in [-1, 1] for phase t in [0, 1]. */
function ecgWave(t: number): number {
  const x = ((t % 1) + 1) % 1
  if (x > 0.12 && x < 0.2) return 0.18 * Math.sin(((x - 0.12) / 0.08) * Math.PI)
  if (x >= 0.26 && x < 0.3) return -0.22 * ((x - 0.26) / 0.04)
  if (x >= 0.3 && x < 0.34) return -0.22 + 1.22 * ((x - 0.3) / 0.04)
  if (x >= 0.34 && x < 0.38) return 1.0 - 1.35 * ((x - 0.34) / 0.04)
  if (x >= 0.38 && x < 0.42) return -0.35 * (1 - (x - 0.38) / 0.04)
  if (x > 0.52 && x < 0.66) return 0.26 * Math.sin(((x - 0.52) / 0.14) * Math.PI)
  return 0
}

function buildFibonacciSphere(count: number, radius: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = []
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / Math.max(1, count - 1)) * 2
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = golden * i
    pts.push(new THREE.Vector3(Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius))
  }
  return pts
}

function smoothWindow(p: number, start: number, peakStart: number, peakEnd: number, end: number): number {
  if (p <= start || p >= end) return 0
  if (p < peakStart) return THREE.MathUtils.smoothstep(p, start, peakStart)
  if (p <= peakEnd) return 1
  return 1 - THREE.MathUtils.smoothstep(p, peakEnd, end)
}

function CoreRig({ progressRef, isMobile, isDark }: { progressRef: React.MutableRefObject<number>; isMobile: boolean; isDark: boolean }) {
  const rootRef = React.useRef<THREE.Group>(null)
  const shellRef = React.useRef<THREE.Mesh>(null)
  const innerCoreRef = React.useRef<THREE.Mesh>(null)
  const ringARef = React.useRef<THREE.Mesh>(null)
  const ringBRef = React.useRef<THREE.Mesh>(null)
  const ringCRef = React.useRef<THREE.Mesh>(null)
  const gridRingRef = React.useRef<THREE.Mesh>(null)
  const layersGroupRef = React.useRef<THREE.Group>(null)
  const nodesRef = React.useRef<THREE.InstancedMesh>(null)
  const linesRef = React.useRef<THREE.LineSegments>(null)
  const packetsRef = React.useRef<THREE.InstancedMesh>(null)

  const nodeCount = isMobile ? 16 : 26
  const baseNodes = React.useMemo(() => buildFibonacciSphere(nodeCount, 1.92), [nodeCount])
  const nodeEdges = React.useMemo(() => {
    const pairs: [number, number][] = []
    for (let i = 0; i < baseNodes.length; i++) {
      for (let j = i + 1; j < baseNodes.length; j++) {
        if (baseNodes[i]!.distanceTo(baseNodes[j]!) < 1.52) {
          pairs.push([i, j])
        }
      }
    }
    return pairs
  }, [baseNodes])

  const ecgPoints = React.useMemo(() => {
    const segs = 128
    const pts: [number, number, number][] = []
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2
      const r = 1.48 + ecgWave((i / segs) * 2) * 0.24
      pts.push([Math.cos(a) * r, ecgWave((i / segs) * 2) * 0.22, Math.sin(a) * r])
    }
    return pts
  }, [])

  const bridgeCurve = React.useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.1, -0.1, 0.2),
        new THREE.Vector3(-0.9, 0.72, 0.4),
        new THREE.Vector3(0.9, 0.72, -0.3),
        new THREE.Vector3(2.1, -0.1, -0.1),
      ]),
    [],
  )
  const bridgePoints = React.useMemo(() => bridgeCurve.getPoints(48).map((v) => [v.x, v.y, v.z] as [number, number, number]), [bridgeCurve])

  const lineGeometry = React.useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(nodeEdges.length * 2 * 3)
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [nodeEdges.length])

  const tempDummy = React.useRef(new THREE.Object3D())
  const currentNodes = React.useRef<THREE.Vector3[]>([])
  if (currentNodes.current.length !== baseNodes.length) {
    currentNodes.current = baseNodes.map((v) => v.clone())
  }
  const targetVec = React.useRef(new THREE.Vector3())
  const smoothPointer = React.useRef({ x: 0, y: 0 })

  React.useEffect(() => {
    return () => {
      lineGeometry.dispose()
    }
  }, [lineGeometry])

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    const p = clamp(progressRef.current, 0, 1)

    const wDisconnect = smoothWindow(p, 0.14, 0.24, 0.38, 0.48)
    const wLayers = smoothWindow(p, 0.36, 0.46, 0.6, 0.7)
    const wBridge = smoothWindow(p, 0.58, 0.68, 0.82, 0.92)

    // Subtle pointer tilt
    smoothPointer.current.x = THREE.MathUtils.lerp(smoothPointer.current.x, state.pointer.x * 0.25, Math.min(1, delta * 3.5))
    smoothPointer.current.y = THREE.MathUtils.lerp(smoothPointer.current.y, state.pointer.y * 0.18, Math.min(1, delta * 3.5))

    if (rootRef.current) {
      rootRef.current.rotation.y = t * 0.14 + smoothPointer.current.x + p * Math.PI * 0.65
      rootRef.current.rotation.x = smoothPointer.current.y * 0.6 + Math.sin(t * 0.45) * 0.06
      rootRef.current.position.y = Math.sin(t * 0.7) * 0.09
    }

    // Outer translucent glass shell shrinks/fades slightly during layer split
    if (shellRef.current) {
      const shellScale = THREE.MathUtils.lerp(1, 0.45, wLayers) * THREE.MathUtils.lerp(1, 0.7, wBridge)
      shellRef.current.scale.setScalar(shellScale)
    }

    if (innerCoreRef.current) {
      const pulse = 1 + Math.sin(t * 2.2) * 0.055
      const coreScale = pulse * (1 - wLayers * 0.45)
      innerCoreRef.current.scale.setScalar(Math.max(0.25, coreScale))
    }

    if (ringARef.current) {
      ringARef.current.rotation.z = t * 0.32
      ringARef.current.position.y = wLayers * 0.85
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.x = t * 0.24
      ringBRef.current.position.y = -wLayers * 0.85
    }
    if (ringCRef.current) {
      ringCRef.current.rotation.y = -t * 0.28
    }
    if (gridRingRef.current) {
      gridRingRef.current.rotation.z = -t * 0.08
    }

    // Diagnostic modality layers (Chapter 2)
    if (layersGroupRef.current) {
      layersGroupRef.current.visible = wLayers > 0.02
      layersGroupRef.current.children.forEach((child, idx) => {
        const offset = (idx - 1.5) * 0.58 * wLayers
        child.position.y = offset
        child.scale.setScalar(0.35 + 0.65 * wLayers)
        child.rotation.z = t * 0.08 * (idx % 2 === 0 ? 1 : -1)
      })
    }

    // Nodes: assemble -> fracture -> cluster bridge -> unified constellation
    if (nodesRef.current) {
      const dummy = tempDummy.current
      const tv = targetVec.current
      const nodes = currentNodes.current
      for (let i = 0; i < nodeCount; i++) {
        const base = baseNodes[i]!
        tv.copy(base)

        if (wDisconnect > 0.01) {
          const drift = 1 + wDisconnect * (0.45 + (i % 5) * 0.16)
          tv.multiplyScalar(drift)
          tv.y += Math.sin(i * 1.7 + t) * 0.22 * wDisconnect
        }

        if (wBridge > 0.01) {
          const isLeft = i % 2 === 0
          const clusterCenter = isLeft ? new THREE.Vector3(-2.1, -0.1, 0.2) : new THREE.Vector3(2.1, -0.1, -0.1)
          const localOffset = base.clone().multiplyScalar(0.32)
          tv.lerpVectors(tv, clusterCenter.add(localOffset), wBridge)
        }

        nodes[i]!.lerp(tv, Math.min(1, delta * 5))
        dummy.position.copy(nodes[i]!)
        const s = 0.048 + Math.sin(t * 2 + i) * 0.008
        dummy.scale.setScalar(s)
        dummy.updateMatrix()
        nodesRef.current.setMatrixAt(i, dummy.matrix)
      }
      nodesRef.current.instanceMatrix.needsUpdate = true
    }

    // Update connecting network lines
    if (linesRef.current) {
      const attr = lineGeometry.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      const nodes = currentNodes.current
      for (let k = 0; k < nodeEdges.length; k++) {
        const [aIdx, bIdx] = nodeEdges[k]!
        const a = nodes[aIdx]!
        const b = nodes[bIdx]!
        const baseIdx = k * 6
        arr[baseIdx] = a.x
        arr[baseIdx + 1] = a.y
        arr[baseIdx + 2] = a.z
        arr[baseIdx + 3] = b.x
        arr[baseIdx + 4] = b.y
        arr[baseIdx + 5] = b.z
      }
      attr.needsUpdate = true
      const mat = linesRef.current.material as THREE.LineBasicMaterial
      mat.opacity = THREE.MathUtils.lerp(isDark ? 0.34 : 0.45, 0.05, wDisconnect)
    }

    // Animated data packets travelling between patient & specialist nodes (Chapter 3)
    if (packetsRef.current) {
      packetsRef.current.visible = wBridge > 0.05
      if (wBridge > 0.05) {
        const dummy = tempDummy.current
        const tv = targetVec.current
        for (let i = 0; i < 3; i++) {
          // Simulate brief mid-flight pause & resume cycle
          const rawPhase = (t * 0.34 + i / 3) % 1
          const phase = rawPhase > 0.45 && rawPhase < 0.58 ? 0.45 : rawPhase
          bridgeCurve.getPointAt(phase, tv)
          dummy.position.copy(tv)
          dummy.scale.setScalar((0.065 + (i === 0 ? 0.015 : 0)) * wBridge)
          dummy.updateMatrix()
          packetsRef.current.setMatrixAt(i, dummy.matrix)
        }
        packetsRef.current.instanceMatrix.needsUpdate = true
      }
    }
  })

  const cyan = '#37D8C5'
  const blue = '#398CFF'

  return (
    <group ref={rootRef}>
      {/* Central illumination */}
      <pointLight position={[0, 0, 0]} intensity={isDark ? 2.4 : 1.4} distance={7} color={cyan} />

      {/* Translucent glass outer shell */}
      <mesh ref={shellRef}>
        <sphereGeometry args={[1.45, isMobile ? 28 : 44, isMobile ? 28 : 44]} />
        {isMobile ? (
          <meshStandardMaterial color="#8aece0" transparent opacity={isDark ? 0.16 : 0.22} roughness={0.18} metalness={0.15} depthWrite={false} />
        ) : (
          <meshPhysicalMaterial
            color={isDark ? '#8aece0' : '#c6f6ef'}
            transparent
            opacity={isDark ? 0.28 : 0.34}
            roughness={0.14}
            metalness={0.05}
            ior={1.38}
            clearcoat={1}
            clearcoatRoughness={0.12}
            depthWrite={false}
          />
        )}
      </mesh>

      {/* Glowing cyan core + soft volumetric aura */}
      <mesh ref={innerCoreRef}>
        <icosahedronGeometry args={[0.46, 3]} />
        <meshStandardMaterial color={cyan} emissive={cyan} emissiveIntensity={isDark ? 1.5 : 0.9} roughness={0.22} />
      </mesh>
      <mesh scale={0.76}>
        <sphereGeometry args={[1, 24, 24]} />
        <meshBasicMaterial color={cyan} transparent opacity={0.12} depthWrite={false} />
      </mesh>

      {/* Orbital rings */}
      <mesh ref={ringARef} rotation={[Math.PI / 3, 0.3, 0]}>
        <torusGeometry args={[1.76, 0.014, 12, 96]} />
        <meshStandardMaterial color={cyan} emissive={cyan} emissiveIntensity={0.6} transparent opacity={0.72} />
      </mesh>
      <mesh ref={ringBRef} rotation={[-Math.PI / 3.4, -0.4, 0.5]}>
        <torusGeometry args={[1.95, 0.012, 12, 96]} />
        <meshStandardMaterial color={blue} emissive={blue} emissiveIntensity={0.55} transparent opacity={0.62} />
      </mesh>
      <mesh ref={ringCRef} rotation={[Math.PI / 2, 0.85, 0]}>
        <torusGeometry args={[1.58, 0.009, 10, 80]} />
        <meshStandardMaterial color={cyan} emissive={cyan} emissiveIntensity={0.35} transparent opacity={0.42} />
      </mesh>

      {/* Fine scientific wireframe grid ring */}
      <mesh ref={gridRingRef} rotation={[Math.PI / 2.2, 0.15, 0]}>
        <torusGeometry args={[2.22, 0.06, 6, 48]} />
        <meshBasicMaterial color={blue} wireframe transparent opacity={0.16} />
      </mesh>

      {/* Procedural ECG waveform loop */}
      <Line points={ecgPoints} color={cyan} lineWidth={1.6} transparent opacity={0.85} />

      {/* Diagnostic layers (Chapter 2) */}
      <group ref={layersGroupRef} visible={false}>
        {[cyan, blue, cyan, '#a4b8be'].map((col, idx) => (
          <mesh key={idx} rotation={[-Math.PI / 2.3, 0, 0]}>
            <cylinderGeometry args={[1.15 - idx * 0.08, 1.15 - idx * 0.08, 0.025, 32]} />
            <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.35} transparent opacity={0.28} depthWrite={false} />
          </mesh>
        ))}
      </group>

      {/* Connected network nodes & edges */}
      <instancedMesh ref={nodesRef} args={[undefined, undefined, nodeCount]}>
        <sphereGeometry args={[1, 12, 12]} />
        <meshStandardMaterial color={cyan} emissive={cyan} emissiveIntensity={0.75} />
      </instancedMesh>
      <lineSegments ref={linesRef} geometry={lineGeometry}>
        <lineBasicMaterial color={blue} transparent opacity={0.34} />
      </lineSegments>

      {/* Connectivity relay arc & travelling packets (Chapter 3) */}
      <Line points={bridgePoints} color={cyan} lineWidth={1.2} transparent opacity={0.35} dashed dashSize={0.14} gapSize={0.08} />
      <instancedMesh ref={packetsRef} args={[undefined, undefined, 3]} visible={false}>
        <sphereGeometry args={[1, 12, 12]} />
        <meshStandardMaterial color="#f4f8ff" emissive={cyan} emissiveIntensity={1.6} />
      </instancedMesh>
    </group>
  )
}

function ContextWatch({ onContextLost }: { onContextLost: () => void }) {
  const { gl } = useThree()
  React.useEffect(() => {
    const dom = gl.domElement
    const handleLost = (e: Event) => {
      e.preventDefault()
      onContextLost()
    }
    dom.addEventListener('webglcontextlost', handleLost)
    return () => {
      dom.removeEventListener('webglcontextlost', handleLost)
    }
  }, [gl, onContextLost])
  return null
}

export default function MedicalCoreScene({ progressRef, isMobile, isDark, onContextLost }: SceneProps) {
  return (
    <Canvas
      dpr={[1, isMobile ? 1.25 : 1.75]}
      camera={{ position: [0, 0.25, isMobile ? 6.6 : 5.4], fov: 42 }}
      gl={{ antialias: !isMobile, alpha: true, powerPreference: 'high-performance' }}
      className="h-full w-full"
    >
      <ambientLight intensity={isDark ? 0.55 : 0.85} />
      <directionalLight position={[4, 5, 5]} intensity={1.2} color="#f4f8ff" />
      <directionalLight position={[-4, -3, -2]} intensity={0.7} color="#398CFF" />
      <CoreRig progressRef={progressRef} isMobile={isMobile} isDark={isDark} />
      <ContextWatch onContextLost={onContextLost} />
    </Canvas>
  )
}
