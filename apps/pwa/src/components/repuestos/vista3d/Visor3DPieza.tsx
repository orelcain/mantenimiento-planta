/**
 * Visor3DPieza — lienzo three.js de una pieza en estilo dibujo técnico (carga diferida).
 *
 * Mismo lenguaje que la vista «pieza sola» del taller inkworks: cámara ortográfica en la
 * isométrica de la lámina, relleno toon claro y las líneas de tinta precalculadas del GLB
 * (sin contorno grueso: Orel lo encontró sucio). El explosionado anima SOLO transform
 * (posición de cada pieza) y el encuadre; con `prefers-reduced-motion` salta directo.
 *
 * Este archivo trae three/R3F: se importa con React.lazy desde `VistaPieza3D`.
 */
import { useEffect, useMemo, useRef, type ElementRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { Modelo3D, Pieza3D } from '@/data/modelos3d'

const TINTA = '#161b26'
const COLOR: Record<Pieza3D['material'] | 'resaltado', string> = {
  cuerpo: '#eef0ec', // plástico blanco (foto de planta)
  acero: '#c3ccd8',
  oscuro: '#a4afbe',
  resaltado: '#5aa0dc', // acento de la app, para la posición pedida
}

// Rampa de 3 tonos: sombreado plano de «dibujo coloreado a mano».
const rampa = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1)
rampa.minFilter = rampa.magFilter = THREE.NearestFilter
rampa.needsUpdate = true
const toon = (hex: string) => new THREE.MeshToonMaterial({ color: hex, gradientMap: rampa, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
const MATERIALES = Object.fromEntries(Object.entries(COLOR).map(([k, v]) => [k, toon(v)])) as Record<keyof typeof COLOR, THREE.MeshToonMaterial>
const MAT_TINTA = new THREE.LineBasicMaterial({ color: TINTA, transparent: true, opacity: 0.85 })
// Resto del conjunto cuando se mira UNA pieza: vidrio tenue que da el contexto sin taparla.
const fantasma = (hex: string) => new THREE.MeshToonMaterial({ color: hex, gradientMap: rampa, transparent: true, opacity: 0.16, depthWrite: false })
const MAT_FANTASMA = Object.fromEntries(Object.entries(COLOR).map(([k, v]) => [k, fantasma(v)])) as Record<keyof typeof COLOR, THREE.MeshToonMaterial>
const MAT_TINTA_FANTASMA = new THREE.LineBasicMaterial({ color: TINTA, transparent: true, opacity: 0.16, depthWrite: false })

const url = (glb: string) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${glb}`
const reducirMovimiento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export interface Visor3DPiezaProps {
  modelo: Modelo3D
  variante: string
  explosionado: boolean
  resaltar: number | null
  /** Con una pieza resaltada: «conjunto» = el resto translúcido; «pieza» = solo ella. */
  contexto?: 'conjunto' | 'pieza'
  /** Cambia para volver a la isométrica de la lámina. */
  vista: number
}

function Escena({ modelo, variante, explosionado, resaltar, contexto = 'conjunto', vista }: Visor3DPiezaProps) {
  const { scene } = useGLTF(url(modelo.glb))
  const { camera, size, invalidate } = useThree()
  const controles = useRef<ElementRef<typeof OrbitControls> | null>(null)
  const grupos = useRef<(THREE.Object3D | null)[]>([])
  const objetivo = useRef({ zoom: 1, centro: new THREE.Vector3() })
  const primera = useRef(true)

  // Un clon por pieza (comparte geometría con el GLB en caché), con sus materiales.
  const piezas = useMemo(() => modelo.piezas.map((p) => {
    // Mirando una pieza: ella con su material real; el resto translúcido o fuera.
    const fuera = resaltar != null && resaltar !== p.pos
    if (fuera && contexto === 'pieza') return null
    const nombre = p.nodo.replace('{v}', variante)
    const src = scene.getObjectByName(nombre)
    if (!src) return null
    const o = src.clone(true)
    o.traverse((c) => {
      if ((c as THREE.LineSegments).isLineSegments) (c as THREE.LineSegments).material = fuera ? MAT_TINTA_FANTASMA : MAT_TINTA
      else if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).material = (fuera ? MAT_FANTASMA : MATERIALES)[p.material]
      if (fuera) c.renderOrder = 1 // el vidrio se dibuja después de la pieza opaca
    })
    const caja = new THREE.Box3().setFromObject(o)
    return { p, o, caja }
  }), [scene, modelo, variante, resaltar, contexto])

  // Otra variante o resaltado: piezas nuevas en su sitio, sin animar desde el origen.
  useEffect(() => { primera.current = true; invalidate() }, [piezas, invalidate])

  // Encuadre: esfera que envuelve las piezas en su posición final.
  useEffect(() => {
    const caja = new THREE.Box3()
    for (const x of piezas) {
      if (!x) continue
      const d = explosionado ? x.p.explosionado : x.p.montado
      caja.union(x.caja.clone().translate(new THREE.Vector3(...d)))
    }
    const esfera = caja.getBoundingSphere(new THREE.Sphere())
    objetivo.current.centro.copy(esfera.center)
    objetivo.current.zoom = Math.min(size.width, size.height) / (2 * esfera.radius * 1.04)
    invalidate()
  }, [piezas, explosionado, size.width, size.height, invalidate])

  // Vista lámina: cámara en la dirección isométrica del catálogo.
  useEffect(() => {
    const c = objetivo.current.centro
    const dir = new THREE.Vector3(...modelo.vistaLamina.dir).normalize()
    camera.up.set(0, 1, 0)
    camera.position.copy(c).addScaledVector(dir, 1000)
    controles.current?.target.copy(c)
    camera.lookAt(c)
    invalidate()
  }, [vista, modelo, camera, invalidate])

  useFrame((_, dt) => {
    const salto = primera.current || reducirMovimiento()
    const k = salto ? 1 : 1 - Math.exp(-dt * 9)
    let quieto = true
    piezas.forEach((x, i) => {
      const g = grupos.current[i]
      if (!x || !g) return
      const d = explosionado ? x.p.explosionado : x.p.montado
      const destino = new THREE.Vector3(...d)
      if (g.position.distanceTo(destino) > 0.05) { g.position.lerp(destino, k); quieto = false } else g.position.copy(destino)
    })
    const cam = camera as THREE.OrthographicCamera
    const { zoom, centro } = objetivo.current
    if (Math.abs(cam.zoom - zoom) > zoom * 0.002) { cam.zoom += (zoom - cam.zoom) * k; quieto = false } else cam.zoom = zoom
    cam.updateProjectionMatrix()
    const ctl = controles.current
    if (ctl && ctl.target.distanceTo(centro) > 0.05) {
      const delta = centro.clone().sub(ctl.target).multiplyScalar(k)
      ctl.target.add(delta); cam.position.add(delta); ctl.update(); quieto = false
    }
    primera.current = false
    if (!quieto) invalidate()
  })

  return (
    <>
      <hemisphereLight args={[0xffffff, 0x8a96aa, 1.5]} />
      <directionalLight position={[400, 800, 600]} intensity={2.2} />
      {piezas.map((x, i) => x && (
        <group key={`${variante}-${x.p.pos}`} ref={(g) => { grupos.current[i] = g }}>
          <primitive object={x.o} />
        </group>
      ))}
      {/* Sin zoom: el encuadre es automático y la rueda debe seguir desplazando la ficha. */}
      <OrbitControls ref={controles} makeDefault enablePan={false} enableZoom={false} enableDamping={false} />
    </>
  )
}

export default function Visor3DPieza(props: Visor3DPiezaProps) {
  return (
    <Canvas
      orthographic
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ position: [0, 0, 1000], zoom: 1, near: 1, far: 5000 }}
      gl={{ antialias: true, alpha: true }}
      aria-label={`Modelo 3D: ${props.modelo.titulo}`}
    >
      <Escena {...props} />
    </Canvas>
  )
}
