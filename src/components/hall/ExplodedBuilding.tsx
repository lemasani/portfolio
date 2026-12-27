import { Suspense, lazy, useRef, useState } from 'react'
import { ClientOnly } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { getGsap, useIsomorphicLayoutEffect } from '@/lib/motion'
import { useInView, useReducedMotion } from '@/lib/use-reduced-motion'
import { ModelBoundary } from './ModelBoundary'

const BuildingScene = lazy(() => import('./BuildingScene'))

const layers = [
  {
    name: 'Cloudflare Worker',
    note: 'Renders every page at the edge, close to whoever is visiting.',
    face: 'bg-ply text-ink',
    edge: 'bg-ply-edge',
  },
  {
    name: 'TanStack Start · React 19',
    note: 'Routes, data loading and components, rendered on the server first.',
    face: 'bg-blue text-placard',
    edge: 'bg-blue-deep',
  },
  {
    name: 'MDX writing',
    note: 'Every post is a file in the repo, with code highlighting and diagrams.',
    face: 'bg-placard text-ink',
    edge: 'bg-wall-deep',
  },
  {
    name: 'Browser only: GSAP · Three.js',
    note: 'The exhibits and motion load here and nowhere else, so the server stays lean.',
    face: 'bg-orange text-ink',
    edge: 'bg-orange-deep',
  },
] as const

function FlatPlates() {
  return (
    <div className="absolute inset-0 flex items-center justify-center [perspective:1800px]" aria-hidden>
      <div className="relative h-[150px] w-[210px] translate-y-14 [transform-style:preserve-3d] [transform:rotateX(58deg)_rotateZ(-40deg)] sm:h-[190px] sm:w-[270px]">
        {layers.map((layer, i) => (
          <div
            key={layer.name}
            className="absolute inset-0 [transform-style:preserve-3d]"
            style={{ transform: `translateZ(${i * 56}px)` }}
          >
            <div className={cn('absolute inset-0 translate-z-[-12px] rounded-md', layer.edge)} />
            <div
              className={cn('absolute inset-0 flex items-end rounded-md border-[3px] border-ink p-3', layer.face)}
            >
              <span className="type-label text-[0.8rem] leading-tight sm:text-[0.95rem]">{layer.name}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * This building's display case: an exploded view of this site.
 * Desktop with motion: the case pins and scrolling pulls the layers apart.
 * Phones and reduced motion: the layers are shown already apart, in order.
 * Before the model loads, or without WebGL, flat CSS plates stand in for it.
 */
export default function ExplodedBuilding() {
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  // 0: stacked, 1: fully apart. Read by the 3D scene on every frame.
  const spread = useRef(1)
  const [active, setActive] = useState(layers.length - 1)
  const reduced = useReducedMotion()
  const near = useInView(stageRef, '600px')
  const visible = useInView(stageRef, '0px')

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const { gsap } = getGsap()
    const mm = gsap.matchMedia()

    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      setActive(-1)
      spread.current = 0
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: 'center center',
          end: '+=130%',
          pin: true,
          scrub: 0.6,
          onUpdate: (self) => {
            const index = Math.min(layers.length - 1, Math.floor(self.progress * (layers.length + 0.4)) - 0)
            setActive(self.progress < 0.04 ? -1 : index)
          },
        },
      })
      tl.to(spread, { current: 1, ease: 'none', duration: 1 })
      return () => {
        spread.current = 1
        setActive(layers.length - 1)
      }
    })

    return () => mm.revert()
  }, [])

  return (
    <div ref={rootRef} className="grid items-center gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
      <div className="ply-frame">
        <div
          ref={stageRef}
          className="relative isolate h-[340px] overflow-hidden rounded-[3px] bg-wall-deep [contain:paint] sm:h-[460px] lg:h-[520px]"
        >
          {near ? (
            <ClientOnly fallback={<FlatPlates />}>
              <ModelBoundary fallback={<FlatPlates />}>
                <Suspense fallback={<FlatPlates />}>
                  <div className="absolute inset-0">
                    <BuildingScene spread={spread} active={active} visible={visible} reduced={reduced} fallback={<FlatPlates />} />
                  </div>
                </Suspense>
              </ModelBoundary>
            </ClientOnly>
          ) : (
            <FlatPlates />
          )}
        </div>
      </div>

      <ol className="flex flex-col-reverse gap-1" aria-label="Layers of this site, bottom to top">
        {layers.map((layer, i) => (
          <li
            key={layer.name}
            className={cn(
              'grid grid-cols-[3rem_1fr] gap-3 border-t-[3px] py-4 transition-colors duration-300',
              active === i ? 'border-orange' : 'border-ink',
            )}
          >
            <span className="text-[2rem] font-black leading-none text-ink [font-stretch:72%]" aria-hidden>
              {String(i + 1)}
            </span>
            <span>
              <span className="block text-[1.125rem] font-bold leading-snug">{layer.name}</span>
              <span className="mt-1 block text-[0.98rem] leading-relaxed text-ink-soft">{layer.note}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
