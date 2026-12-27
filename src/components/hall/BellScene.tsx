import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows } from '@react-three/drei'
import * as THREE from 'three'
import { GalleryLight, MODELS, useHallModel } from './hall-model'
import { dress, useFinishes } from './hall-materials'

interface BellSceneProps {
  ring: number
  active: boolean
  reduced: boolean
  onRing: () => void
}

const RINGS = 3
/** How far the knob can drop before it meets the nut, in millimetres. */
const KNOB_TRAVEL = 8
const KNOB_REST = 135

function Bell({ ring, reduced, onRing }: Omit<BellSceneProps, 'active'>) {
  const { root, parts } = useHallModel(MODELS.bell)
  const finishes = useFinishes()
  const dome = useMemo(() => {
    dress(parts.bell_base, finishes.coated('#1a1c21'))
    dress(parts.bell_dome, finishes.paint('#ff5a1f', 1))
    for (const name of ['bell_ring', 'bell_screws', 'bell_hammer', 'bell_nut', 'bell_plunger']) {
      dress(parts[name], finishes.metal('#d9dce1', 0.16))
    }
    dress(parts.bell_works, finishes.metal('#a9adb6', 0.35))
    return [parts.bell_dome, parts.bell_nut]
  }, [parts, finishes])
  const rig = useRef<THREE.Group>(null)
  const waves = useRef<(THREE.Mesh | null)[]>([])
  const strike = useRef(0)
  const waveT = useRef<number[]>(Array(RINGS).fill(-1))
  const { pointer } = useThree()

  useEffect(() => {
    if (ring === 0) return
    strike.current = 1
    waveT.current = waveT.current.map((_, i) => -i * 0.16)
  }, [ring])

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 1 / 20)
    strike.current *= Math.pow(0.03, delta)
    const s = strike.current

    // Knob snaps down, then springs back up.
    parts.bell_plunger.position.z = KNOB_REST - Math.min(1, s * 3) * KNOB_TRAVEL
    const shake = reduced ? 0 : Math.sin(state.clock.elapsedTime * 46) * 0.03 * s
    for (const part of dome) part.rotation.set(shake * 0.6, shake, 0)
    if (rig.current && !reduced) {
      rig.current.rotation.y = THREE.MathUtils.lerp(rig.current.rotation.y, pointer.x * 0.35, 0.05)
      rig.current.rotation.x = THREE.MathUtils.lerp(rig.current.rotation.x, -pointer.y * 0.12, 0.05)
    }

    waveT.current = waveT.current.map((t, i) => {
      const mesh = waves.current[i]
      if (t < -0.99 || reduced) {
        if (mesh) mesh.visible = false
        return t
      }
      const next = t + delta
      if (mesh) {
        const k = Math.max(0, next) / 1.1
        mesh.visible = next > 0 && k < 1
        mesh.scale.setScalar(1 + k * 1.15)
        const material = mesh.material as THREE.MeshBasicMaterial
        material.opacity = (1 - k) * 0.7
      }
      return next > 1.1 ? -1 : next
    })
  })

  return (
    <group ref={rig} position={[0, -0.55, 0]}>
      <group
        onClick={(event) => {
          event.stopPropagation()
          onRing()
        }}
        onPointerOver={() => {
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = ''
        }}
      >
        <primitive object={root} />
      </group>

      {/* Sound rings */}
      {Array.from({ length: RINGS }).map((_, i) => (
        <mesh
          key={i}
          ref={(mesh) => {
            waves.current[i] = mesh
          }}
          position={[0, 1.0, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          visible={false}
        >
          <torusGeometry args={[1.1, 0.025, 8, 96]} />
          <meshBasicMaterial color="#16181d" transparent opacity={0} />
        </mesh>
      ))}

      <ContactShadows position={[0, 0, 0]} scale={6} blur={2.2} far={2} opacity={0.4} color="#16181d" />
    </group>
  )
}

export default function BellScene(props: BellSceneProps) {
  return (
    <Canvas
      frameloop={props.active ? 'always' : 'demand'}
      dpr={[1, 1.75]}
      camera={{ position: [0, 3.6, 7.6], fov: 30 }}
      shadows={{ type: THREE.VSMShadowMap }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping }}
      onCreated={({ camera }) => camera.lookAt(0, 0.45, 0)}
      fallback={
        <p className="absolute inset-x-6 top-1/2 max-w-[34ch] -translate-y-1/2 text-[1rem] text-ink-soft">
          The bell is a 3D model, and your browser has WebGL turned off. The button below still copies my email.
        </p>
      }
      aria-hidden
    >
      <GalleryLight floor={-0.55} reach={3.2} shadowOpacity={0.28} />
      <Suspense fallback={null}>
        <Bell ring={props.ring} reduced={props.reduced} onRing={props.onRing} />
      </Suspense>
    </Canvas>
  )
}
