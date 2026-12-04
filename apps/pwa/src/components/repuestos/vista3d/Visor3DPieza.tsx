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
import { calcularSilueta, prepararSilueta, type Silueta } from './silueta'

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
  resaltar: readonly number[]
  /** Con piezas resaltadas: «conjunto» = el resto translúcido; «pieza» = solo ellas. */
  contexto?: 'conjunto' | 'pieza'
  /** Cambia para volver a la isométrica de la lámina. */
  vista: number
  /** Desarme por pasos: piezas con `paso` ≤ este valor quedan afuera (null = según `explosionado`). */
  paso?: number | null
}

const CERO = [0, 0, 0] as const

function Escena({ modelo, variante, explosionado, resaltar, contexto = 'conjunto', vista, paso = null }: Visor3DPiezaProps) {
  // Una pieza está afuera si todo está explosionado o si ya salió en el desarme por pasos.
  const afuera = (p: Pieza3D) => explosionado || (paso != null && p.paso != null && p.paso <= paso)
  const { scene } = useGLTF(url(modelo.glb))
  const { camera, size, invalidate } = useThree()
  const controles = useRef<ElementRef<typeof OrbitControls> | null>(null)
  const grupos = useRef<(THREE.Object3D | null)[]>([])
  const objetivo = useRef({ zoom: 1, centro: new THREE.Vector3() })
  const primera = useRef(true)
  // El encuadre automático solo corre tras explotar/unir o «Vista lámina»; después manda el usuario (zoom, paneo).
  const encuadrando = useRef(true)

  // Un clon por pieza (comparte geometría con el GLB en caché), con sus materiales y una línea de
  // silueta por malla: el contorno de cilindros y curvas depende del punto de vista (no viene en el GLB).
  const piezas = useMemo(() => modelo.piezas.map((p) => {
    // Mirando una pieza: ella con su material real; el resto translúcido o fuera.
    const fuera = resaltar.length > 0 && !resaltar.includes(p.pos)
    if (fuera && contexto === 'pieza') return null
    const nombre = p.nodo.replace('{v}', variante)
    const src = scene.getObjectByName(nombre)
    if (!src) return null
    const o = src.clone(true)
    const siluetas: { malla: THREE.Mesh; s: Silueta; linea: THREE.LineSegments }[] = []
    o.traverse((c) => {
      if ((c as THREE.LineSegments).isLineSegments) (c as THREE.LineSegments).material = fuera ? MAT_TINTA_FANTASMA : MAT_TINTA
      else if ((c as THREE.Mesh).isMesh) {
        const malla = c as THREE.Mesh
        malla.material = (fuera ? MAT_FANTASMA : MATERIALES)[p.material]
        siluetas.push({ malla, s: prepararSilueta(malla.geometry), linea: new THREE.LineSegments(new THREE.BufferGeometry(), fuera ? MAT_TINTA_FANTASMA : MAT_TINTA) })
      }
      if (fuera) c.renderOrder = 1 // el vidrio se dibuja después de la pieza opaca
    })
    for (const x of siluetas) x.malla.add(x.linea)
    const caja = new THREE.Box3().setFromObject(o)
    return { p, o, caja, siluetas }
  }), [scene, modelo, variante, resaltar, contexto])
  const ultimaDir = useRef('')

  // Otra variante o resaltado: piezas nuevas en su sitio, sin animar desde el origen.
  useEffect(() => { primera.current = true; ultimaDir.current = ''; invalidate() }, [piezas, invalidate])

  // Encuadre: esfera que envuelve las piezas en su posición final.
  useEffect(() => {
    const caja = new THREE.Box3()
    for (const x of piezas) {
      if (!x || (x.p.soloExplosionado && !afuera(x.p))) continue
      const d = afuera(x.p) ? x.p.explosionado : x.p.montado
      caja.union(x.caja.clone().translate(new THREE.Vector3(...d)))
    }
    // Ajuste en el plano de la lámina (no la esfera envolvente): un conjunto alto explosionado llena el lienzo.
    const dir = new THREE.Vector3(...modelo.vistaLamina.dir).normalize()
    const der = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), arr = dir.clone().cross(der)
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
    for (let k = 0; k < 8; k++) {
      const q = new THREE.Vector3(k & 1 ? caja.max.x : caja.min.x, k & 2 ? caja.max.y : caja.min.y, k & 4 ? caja.max.z : caja.min.z)
      const u = q.dot(der), v = q.dot(arr)
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
    }
    const c = caja.getCenter(new THREE.Vector3())
    objetivo.current.centro.copy(der.clone().multiplyScalar((u0 + u1) / 2).addScaledVector(arr, (v0 + v1) / 2).addScaledVector(dir, c.dot(dir)))
    objetivo.current.zoom = 0.92 * Math.min(size.width / (u1 - u0), size.height / (v1 - v0))
    encuadrando.current = true
    invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `afuera` depende solo de explosionado y paso
  }, [piezas, explosionado, paso, modelo, size.width, size.height, invalidate])

  // Desarme por pasos: las piezas que salen en el paso actual van con el color de acento.
  useEffect(() => {
    for (const x of piezas) {
      if (!x || (resaltar.length > 0 && !resaltar.includes(x.p.pos))) continue
      const mat = paso != null && paso > 0 && x.p.paso === paso ? MATERIALES.resaltado : MATERIALES[x.p.material]
      for (const s of x.siluetas) s.malla.material = mat
    }
    invalidate()
  }, [piezas, paso, resaltar, invalidate])

  // Vista lámina: cámara en la dirección isométrica del catálogo.
  useEffect(() => {
    const c = objetivo.current.centro
    const dir = new THREE.Vector3(...modelo.vistaLamina.dir).normalize()
    camera.up.set(0, 1, 0)
    camera.position.copy(c).addScaledVector(dir, 1000)
    controles.current?.target.copy(c)
    camera.lookAt(c)
    encuadrando.current = true
    invalidate()
  }, [vista, modelo, camera, invalidate])

  useFrame((_, dt) => {
    const salto = primera.current || reducirMovimiento()
    const k = salto ? 1 : 1 - Math.exp(-dt * 9)
    let quieto = true
    piezas.forEach((x, i) => {
      const g = grupos.current[i]
      if (!x || !g) return
      const fuera = afuera(x.p)
      g.visible = fuera || !x.p.soloExplosionado
      const d = fuera ? x.p.explosionado : x.p.montado
      const destino = new THREE.Vector3(...d)
      if (g.position.distanceTo(destino) > 0.05) { g.position.lerp(destino, k); quieto = false } else g.position.copy(destino)
      const r = (fuera && x.p.rotExplosionado) || x.p.rot || CERO
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...r.map(v => v * Math.PI / 180) as [number, number, number]))
      if (g.quaternion.angleTo(q) > 0.001) { g.quaternion.slerp(q, k); quieto = false } else g.quaternion.copy(q)
    })
    const cam = camera as THREE.OrthographicCamera
    const { zoom, centro } = objetivo.current
    const ctl = controles.current
    if (encuadrando.current) {
      let llego = true
      if (Math.abs(cam.zoom - zoom) > zoom * 0.002) { cam.zoom += (zoom - cam.zoom) * k; llego = false } else cam.zoom = zoom
      cam.updateProjectionMatrix()
      if (ctl && ctl.target.distanceTo(centro) > 0.05) {
        const delta = centro.clone().sub(ctl.target).multiplyScalar(k)
        ctl.target.add(delta); cam.position.add(delta); ctl.update(); llego = false
      }
      if (llego) encuadrando.current = false; else quieto = false
    }
    primera.current = false
    // Siluetas: solo cuando cambia la dirección de la cámara (girar), no en cada cuadro.
    const dir = cam.position.clone().sub(ctl?.target ?? centro).normalize()
    const clave = dir.toArray().map(v => v.toFixed(3)).join()
    if (clave !== ultimaDir.current) {
      ultimaDir.current = clave
      const q = new THREE.Quaternion()
      for (const x of piezas) for (const s of x?.siluetas ?? []) {
        s.malla.getWorldQuaternion(q)
        calcularSilueta(s.s, dir.clone().applyQuaternion(q.invert()), s.linea.geometry)
      }
    }
    if (!quieto) invalidate()
  })

  return (
    <>
      <hemisphereLight args={[0xffffff, 0x8a96aa, 1.5]} />
      <directionalLight position={[400, 800, 600]} intensity={2.2} />
      {piezas.map((x, i) => x && (
        <group key={`${variante}-${i}`} ref={(g) => { grupos.current[i] = g }}>
          <primitive object={x.o} />
        </group>
      ))}
      {/* Girar, zoom (rueda/pellizco) y paneo (clic derecho/dos dedos); «Vista lámina» vuelve al encuadre. */}
      <OrbitControls ref={controles} makeDefault enableDamping={false} zoomToCursor minZoom={0.05} maxZoom={60}
        onStart={() => { encuadrando.current = false }} />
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
