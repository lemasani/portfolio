import { type ReactNode, type RefObject, Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Html } from '@react-three/drei'
import * as THREE from 'three'
import { cn } from '@/lib/utils'
import { GalleryLight, MODELS, useHallModel } from './hall-model'
import { dress, useFinishes } from './hall-materials'

interface BuildingSceneProps {
  /** 0: stacked, 1: fully apart. */
  spread: RefObject<number>
  active: number
  visible: boolean
  reduced: boolean
  fallback: ReactNode
}

// Heights in millimetres, from the model.
const LAYERS = 4
const LAYER_Z = [60, 116, 172, 228]
const POST_HEIGHT = 222
const CAP_Z = 262
/** Extra gap between neighbouring layers when fully apart. */
const GAP = 34
/** Where the exhibit stands, in scene units. */
const FLOOR = -1.4

function Building({ spread, active, reduced }: Omit<BuildingSceneProps, 'visible' | 'fallback'>) {
  const { root, parts } = useHallModel(MODELS.building)
  const finishes = useFinishes()
  useMemo(() => {
    const ink = finishes.coated('#16181d')
    const steel = finishes.metal('#cfd2d8', 0.24)
    const white = finishes.paint('#f4f4f1', 0.2)
    dress(parts.plinth, finishes.birch, 'z')
    dress(parts.layer1, finishes.birch, 'z')
    dress(parts.layer2, finishes.paint('#1a3db5', 0.45))
    dress(parts.layer3, white)
    dress(parts.layer4, finishes.paint('#ff5a1f', 0.45))
    for (const name of ['inlay1', 'inlay3', 'inlay4']) dress(parts[name], ink)
    dress(parts.inlay2, white)
    for (const name of ['posts', 'collars_0', 'collars_1', 'collars_2', 'collars_3']) dress(parts[name], steel)
    dress(parts.post_caps, finishes.paint('#ff5a1f', 0.8))
  }, [parts, finishes])
  const rig = useRef<THREE.Group>(null)
  const tags = useRef<(THREE.Group | null)[]>([])
  const lean = useRef(0)
  const { viewport, pointer, invalidate } = useThree()
  const fit = Math.min(1, viewport.width / 4.5)

  useEffect(() => invalidate(3), [active, invalidate, root])

  useFrame(() => {
    const p = spread.current ?? 1
    for (let i = 0; i < LAYERS; i++) {
      const lift = i * GAP * p
      parts[`layer${i + 1}`].position.z = LAYER_Z[i] + lift
      parts[`inlay${i + 1}`].position.z = LAYER_Z[i] + 12 + lift
      parts[`collars_${i}`].position.z = LAYER_Z[i] - 6 + lift
      tags.current[i]?.position.set(-1.45, (LAYER_Z[i] + 6 + lift) / 100, 0.1)
    }
    // The posts grow with the stack, so every layer stays on its rails.
    const rise = (LAYERS - 1) * GAP * p
    parts.posts.scale.z = (POST_HEIGHT + rise) / POST_HEIGHT
    parts.post_caps.position.z = CAP_Z + rise

    if (rig.current) {
      if (!reduced) lean.current = THREE.MathUtils.lerp(lean.current, pointer.x * 0.14, 0.06)
      rig.current.rotation.y = 0.5 + p * 0.16 + lean.current
      rig.current.position.y = FLOOR
    }
  })

  return (
    <group scale={fit}>
      <group ref={rig}>
        <primitive object={root} />
        {LAYER_Z.map((_, i) => (
          <group
            key={i}
            ref={(group) => {
              tags.current[i] = group
              // Reduced motion draws a single frame, so start in the right place.
              group?.position.set(-1.45, (LAYER_Z[i] + 6 + i * GAP * (spread.current ?? 1)) / 100, 0.1)
            }}
          >
            <Html center zIndexRange={[5, 0]} className="pointer-events-none select-none">
              <span
                className={cn(
                  'type-label grid size-7 place-items-center rounded-full border-[3px] border-ink text-[0.95rem] leading-none text-ink transition-colors duration-300',
                  active === i ? 'bg-orange' : 'bg-placard',
                )}
              >
                {i + 1}
              </span>
            </Html>
          </group>
        ))}
        <ContactShadows position={[0, -0.005, 0]} scale={6} blur={1.2} far={0.4} opacity={0.5} color="#16181d" />
      </group>
    </group>
  )
}

export default function BuildingScene({ visible, fallback, ...props }: BuildingSceneProps) {
  return (
    <Canvas
      frameloop={visible && !props.reduced ? 'always' : 'demand'}
      dpr={[1, 1.75]}
      camera={{ position: [0, 4.6, 9.2], fov: 32 }}
      shadows={{ type: THREE.VSMShadowMap }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping }}
      onCreated={({ camera }) => camera.lookAt(0, 0.22, 0)}
      fallback={fallback}
      aria-hidden
    >
      <GalleryLight floor={FLOOR} reach={4.5} shadowOpacity={0.26} />
      <Suspense fallback={null}>
        <Building {...props} />
      </Suspense>
    </Canvas>
  )
}
