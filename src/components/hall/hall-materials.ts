import { useEffect, useMemo } from 'react'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'

/*
 * Real-world finishes for the hall's models. The GLB files carry shape and
 * part names only, so wood grain, paint, metal and glass are applied here.
 */

type Axis = 'x' | 'y' | 'z'
const AXES: Axis[] = ['x', 'y', 'z']

/**
 * Flat-projects texture coordinates from a part's own millimetres.
 * With `thickness`, triangles on the cut edge go to material group 1 and the
 * broad faces to group 0, so plywood shows its layers only where it was cut.
 */
export function projectUv(source: THREE.BufferGeometry, tile: number, thickness?: Axis) {
  const flat = source.index ? source.toNonIndexed() : source.clone()
  const position = flat.getAttribute('position')
  const normal = flat.getAttribute('normal')
  flat.computeBoundingBox()
  const box = flat.boundingBox as THREE.Box3
  const depth = thickness ? box.max[thickness] - box.min[thickness] : 1
  const triangles = position.count / 3
  const order: number[][] = [[], []]
  const n = new THREE.Vector3()
  const major: Axis[] = []

  for (let t = 0; t < triangles; t++) {
    n.set(0, 0, 0)
    for (let k = 0; k < 3; k++) {
      n.x += Math.abs(normal.getX(t * 3 + k))
      n.y += Math.abs(normal.getY(t * 3 + k))
      n.z += Math.abs(normal.getZ(t * 3 + k))
    }
    const axis = AXES.reduce((best, a) => (n[a] > n[best] ? a : best), 'x' as Axis)
    major.push(axis)
    order[thickness && axis !== thickness ? 1 : 0].push(t)
  }

  const out = { position: [] as number[], normal: [] as number[], uv: [] as number[] }
  const p = new THREE.Vector3()
  for (const [group, list] of order.entries()) {
    for (const t of list) {
      for (let k = 0; k < 3; k++) {
        const i = t * 3 + k
        p.fromBufferAttribute(position as THREE.BufferAttribute, i)
        out.position.push(p.x, p.y, p.z)
        out.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i))
        if (group === 1 && thickness) {
          const along = AXES.filter((a) => a !== thickness && a !== major[t])[0]
          out.uv.push(p[along] / tile, (p[thickness] - box.min[thickness]) / depth)
        } else {
          const [u, v] = AXES.filter((a) => a !== major[t])
          out.uv.push(p[u] / tile, p[v] / tile)
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2))
  if (thickness) {
    geometry.addGroup(0, order[0].length * 3, 0)
    geometry.addGroup(order[0].length * 3, order[1].length * 3, 1)
  }
  flat.dispose()
  return geometry
}

/** Faint brush and roller marks, so paint never looks like plastic. */
function paintTexture() {
  const size = 256
  const data = new Uint8Array(size * size * 4)
  let seed = 7
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const coarse = Array.from({ length: 33 * 33 }, random)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * 32
      const gy = (y / size) * 32
      const x0 = Math.floor(gx)
      const y0 = Math.floor(gy)
      const at = (a: number, b: number) => coarse[(b % 32) * 33 + (a % 32)]
      const fx = gx - x0
      const fy = gy - y0
      const smooth =
        (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
      const value = Math.round(150 + smooth * 70 + random() * 26)
      data.set([value, value, value, 255], (y * size + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function useFinishes() {
  const [faceSource, edgeSource] = useTexture(['/hall/birch-face.webp', '/hall/birch-edge.webp'])

  const finishes = useMemo(() => {
    const wrap = (source: THREE.Texture) => {
      const texture = source.clone()
      texture.colorSpace = THREE.SRGBColorSpace
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.anisotropy = 8
      texture.needsUpdate = true
      return texture
    }
    const face = wrap(faceSource)
    const edge = wrap(edgeSource)
    const grain = paintTexture()
    const made: THREE.Material[] = []
    const keep = <M extends THREE.Material>(material: M) => {
      made.push(material)
      return material
    }

    return {
      /** [broad face, cut edge], for geometry from `projectUv(…, thickness)`. */
      birch: [
        keep(new THREE.MeshPhysicalMaterial({ map: face, bumpMap: face, bumpScale: 1.2, roughness: 0.58, clearcoat: 0.18, clearcoatRoughness: 0.5 })),
        keep(new THREE.MeshStandardMaterial({ map: edge, bumpMap: edge, bumpScale: 1.5, roughness: 0.78 })),
      ],
      /** Enamel over wood. */
      paint: (color: string, gloss = 0.35) =>
        keep(
          new THREE.MeshPhysicalMaterial({
            color,
            roughness: 0.5,
            roughnessMap: grain,
            bumpMap: grain,
            bumpScale: 0.08,
            clearcoat: gloss,
            clearcoatRoughness: 0.28,
          }),
        ),
      metal: (color: string, roughness = 0.28) =>
        keep(new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, envMapIntensity: 2 })),
      /** Powder-coated steel. */
      coated: (color: string) =>
        keep(new THREE.MeshPhysicalMaterial({ color, roughness: 0.62, bumpMap: grain, bumpScale: 0.25, clearcoat: 0.12, clearcoatRoughness: 0.5 })),
      glass: () => keep(new THREE.MeshPhysicalMaterial({ color: '#05070a', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 })),
      dispose: () => {
        made.forEach((material) => material.dispose())
        ;[face, edge, grain].forEach((texture) => texture.dispose())
      },
    }
  }, [faceSource, edgeSource])

  useEffect(() => () => finishes.dispose(), [finishes])
  return finishes
}

export type Finishes = ReturnType<typeof useFinishes>

/** Gives a part its finish, with grain at real size. */
export function dress(mesh: THREE.Mesh | undefined, material: THREE.Material | THREE.Material[], thickness?: Axis, tile = thickness ? 420 : 90) {
  if (!mesh) return
  mesh.geometry = projectUv(mesh.geometry, tile, thickness)
  mesh.material = material
  mesh.castShadow = true
  mesh.receiveShadow = true
}
