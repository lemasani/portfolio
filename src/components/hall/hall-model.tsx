import { useMemo } from 'react'
import { Environment, Lightformer, useGLTF } from '@react-three/drei'
import * as THREE from 'three'

/*
 * The hall's models are designed in millimetres with Z up. Each file has one
 * root node that turns them into scene units (100 mm = 1 unit, Y up), so any
 * node inside the root is moved in millimetres, and "up" is position.z.
 */

export const MODELS = {
  sync: '/hall/models/exhibit01.glb',
  building: '/hall/models/exhibit06.glb',
  bell: '/hall/models/bell.glb',
} as const

/** A private copy of a model, with its parts by name. */
export function useHallModel(url: string) {
  // No Draco or Meshopt: the files need neither, so no decoder is downloaded.
  const { scene } = useGLTF(url, false, false)
  return useMemo(() => {
    const root = scene.clone(true)
    const parts: Record<string, THREE.Mesh> = {}
    root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh) {
        mesh.castShadow = true
        parts[mesh.name] = mesh
      }
    })
    return { root, parts }
  }, [scene])
}

interface GalleryLightProps {
  /** Where the floor is, in scene units. */
  floor: number
  /** Half the width of the area that needs shadows. */
  reach: number
  shadowColor?: string
  shadowOpacity?: number
  /** Smaller shadow maps for modest hardware. */
  light?: boolean
}

/**
 * A skylit gallery: large soft panels to reflect, one key light that casts
 * real shadows, and a floor that shows only those shadows.
 */
export function GalleryLight({ floor, reach, shadowColor = '#16181d', shadowOpacity = 0.3, light = false }: GalleryLightProps) {
  return (
    <>
      <Environment frames={1} resolution={light ? 128 : 256} environmentIntensity={0.6}>
        <color attach="background" args={['#b4b8c0']} />
        <Lightformer form="rect" intensity={5} position={[0, 7, 1]} rotation-x={Math.PI / 2} scale={[9, 3, 1]} />
        <Lightformer form="rect" intensity={3} position={[0, 7, -4]} rotation-x={Math.PI / 2} scale={[9, 1.4, 1]} />
        <Lightformer form="rect" intensity={3.2} position={[-7, 3, 3]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
        <Lightformer form="rect" intensity={1.4} position={[7, 2, 4]} rotation-y={-Math.PI / 2} scale={[2, 6, 1]} />
        <Lightformer form="rect" color="#33363d" intensity={1} position={[0, -5, 0]} rotation-x={-Math.PI / 2} scale={[20, 20, 1]} />
      </Environment>
      <directionalLight
        castShadow
        position={[-4.5, 10, 5.5]}
        intensity={1.5}
        color="#fff6ea"
        shadow-mapSize={light ? [1024, 1024] : [2048, 2048]}
        shadow-radius={9}
        shadow-blurSamples={16}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      >
        <orthographicCamera attach="shadow-camera" args={[-reach, reach, reach, -reach, 1, 26]} />
      </directionalLight>
      {/* Fill from the visitor's side, so faces in shade keep their colour. */}
      <directionalLight position={[3, 3.5, 9]} intensity={0.75} />
      <mesh position={[0, floor, 0]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <shadowMaterial color={shadowColor} opacity={shadowOpacity} />
      </mesh>
    </>
  )
}
