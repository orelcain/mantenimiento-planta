/**
 * EscenaTallerB142 — la línea de proceso de la BAADER 142 en 3D (carga diferida: trae three/R3F).
 *
 * Plan `docs/repuestos-3d/TALLER_MAESTRO.md`, opción A: las 9 estaciones en el orden del pescado sobre el
 * transporte (carros y prismas). La estación elegida va en detalle (GLB con tinta); las demás piezas reales van
 * en silueta (la misma GLB con material plano y sin tinta) y lo que falta, como caja fantasma punteada con su
 * número de figura. Todo el excavador A sale de un solo ángulo (`cicloExcavadorA`), como en el taller Inkworks.
 *
 * Marco: el del mecanismo (mm). La raíz se refleja en X para la vista del operador (los carros van de derecha a
 * izquierda), y cada figura entra con el marco de su lámina (`excFrame` del kit): los dos espejos se compensan.
 * El fondo es papel blanco en ambos temas (decisión 03-12 de la vista 3D): excepción declarada de la piel.
 */
import { useEffect, useMemo, useRef, type ElementRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { Pieza3D, Vec3 } from '@/data/modelos3d'
import {
  HERRAMIENTAS_B142, TRANSPORTE_B142, modeloPorId, type Colocacion, type GrupoMovil, type Herramienta,
} from '@/data/talleres3d'
import {
  CARRO_TOP, ENCODER, F, FISH_R, FISH_Y, LEAN, O, PINON, PRISMAS_TRAMO, PITCH, S, TRAVEL, Z_BARRA, Z_HERRAMIENTA,
  ANUS, cicloExcavadorA, xcOf,
} from '@/data/talleres3d/excavadorA'
import { COLOR, TINTA, reducirMovimiento, toon, urlPublica } from '@/components/repuestos/vista3d/materiales'

const D2R = Math.PI / 180
const VEL = 90 // grados de avance por segundo: un pescado cada 4 s (ritmo ilustrativo)

const MAT = Object.fromEntries(Object.entries(COLOR).map(([k, v]) => [k, toon(v)])) as Record<keyof typeof COLOR, THREE.MeshToonMaterial>
const MAT_TINTA = new THREE.LineBasicMaterial({ color: TINTA, transparent: true, opacity: 0.85 })
const MAT_SILUETA = new THREE.MeshBasicMaterial({ color: '#d7dce4', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
const MAT_SILUETA_BORDE = new THREE.MeshBasicMaterial({ color: '#c4cad5' })
const MAT_PEZ = toon('#f0b9a4', { transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: false })
const MAT_FANTASMA = new THREE.MeshBasicMaterial({ color: '#9aa3b2', transparent: true, opacity: 0.08, depthWrite: false })
const lineaPunteada = (hex: string) => new THREE.LineDashedMaterial({ color: hex, dashSize: 14, gapSize: 10, transparent: true, opacity: 0.9 })
const MAT_PUNTEADA = lineaPunteada('#8b94a3')
const MAT_PUNTEADA_ELEGIDA = lineaPunteada('#2e75b6')

/** Figuras con modelo que el taller monta (el amortiguador 87 viene explosionado en una malla: solo va en el despiece). */
const MODELOS_A = ['baader-142-brazo-a', 'baader-142-soporte-b', 'baader-142-rascador-a', 'baader-142-barra-traccion', 'baader-142-caja-accionamiento'] as const
const URLS = [...MODELOS_A, ...TRANSPORTE_B142.figuras].map(id => urlPublica(modeloPorId(id)!.glb))
const EXC_A = HERRAMIENTAS_B142.find(h => h.est === 8)!

// Geometría del transporte, en el marco de cada «unidad» (un carro con su tramo de cadena y su pescado).
const Z_PEZ = Z_HERRAMIENTA + 75
const CH_Y = CARRO_TOP - 60
const PRISMA_Y = CH_Y + 13 + 3
const CX = 300
const sX = (sp: number) => CX + (2.5 - sp) * PITCH
const OREJETAS = PRISMAS_TRAMO.map((_, j) => (j === 0 ? 6 : 6 + 2 * j))
const X_MIN = Math.min(...HERRAMIENTAS_B142.map(h => h.x)) - 400
const X_MAX = Math.max(...HERRAMIENTAS_B142.map(h => h.x)) + 400
/** Carros que caben a lo largo de la línea (k = −1 … N). */
const UNIDADES = Array.from({ length: Math.ceil((X_MAX - X_MIN) / TRAVEL) + 2 }, (_, i) => i - 1)

// Caja fantasma de una estación: medida de esquema (la lámina aún no está modelada).
const CAJA = { w: 360, h: 420, d: 300 }
const Y_CAJA = CARRO_TOP + 80 + CAJA.h / 2

export interface EscenaTallerProps {
  /** Estación elegida (0 = transporte). */
  est: number
  sola: boolean
  explosionar: boolean
  andando: boolean
  /** Avance del carro (grados) cuando no anda. */
  phi: number
  onPhi?: (phi: number) => void
  resaltar: { modelo: string; pos: number } | null
  /** Cambia para volver a la vista inicial. */
  vista: number
  onListo?: () => void
}

interface Nodo { obj: THREE.Object3D; montado: THREE.Vector3; explosionado: THREE.Vector3; pieza?: Pieza3D; modelo: string }

/** Clona un nodo del GLB con su material; `tinta` = con las líneas precalculadas (detalle) o sin ellas (silueta). */
function clonar(src: THREE.Object3D, mat: THREE.Material, tinta: boolean) {
  const o = src.clone(true)
  o.traverse(c => {
    if ((c as THREE.LineSegments).isLineSegments) { (c as THREE.LineSegments).material = MAT_TINTA; c.visible = tinta }
    else if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).material = mat
  })
  return o
}

/** Marco de la lámina dentro de su grupo: igual que `excFrame` del kit. */
function marco(c: Colocacion) {
  const afuera = new THREE.Group()
  afuera.position.set(...c.pos)
  if (c.rz) afuera.rotation.z = c.rz * D2R
  const m = new THREE.Group()
  m.rotation.y = c.marco === '103' ? Math.PI / 2 : -Math.PI / 2
  m.scale.set(1, 1, -1)
  afuera.add(m)
  return { afuera, m }
}

/** Caja punteada con su rótulo (lo que todavía no tiene modelo cerrado). */
function CajaFantasma({ pos, tam, elegida, rotulo, sub }: { pos: Vec3; tam: Vec3; elegida: boolean; rotulo: string; sub: string }) {
  const bordes = useMemo(() => {
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(...tam)), elegida ? MAT_PUNTEADA_ELEGIDA : MAT_PUNTEADA)
    l.computeLineDistances()
    return l
  }, [tam, elegida])
  return (
    <group position={pos}>
      <mesh material={MAT_FANTASMA}><boxGeometry args={tam as unknown as [number, number, number]} /></mesh>
      <primitive object={bordes} />
      <Html position={[0, tam[1] / 2 + 30, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div className={`whitespace-nowrap rounded-full px-2 py-0.5 text-caption tabular-nums shadow-sm ${elegida ? 'bg-[#2e75b6] text-white' : 'bg-white/90 text-[#5b6475] ring-1 ring-[#d5dae3]'}`}>
          <b className="font-semibold">{rotulo}</b> <span>{sub}</span>
        </div>
      </Html>
    </group>
  )
}

function rotuloFigs(h: Herramienta) {
  const figs = h.fantasmas.map(f => f.fig).filter(f => f !== '—')
  if (!figs.length) return 'sin lámina'
  return figs.length > 3 ? `fig. ${figs[0]}–${figs[figs.length - 1]}` : `fig. ${figs.join(', ')}`
}

function Escena({ est, sola, explosionar, andando, phi, onPhi, resaltar, vista, onListo }: EscenaTallerProps) {
  const gltfs = useGLTF(URLS)
  const { camera, size, invalidate } = useThree()
  const controles = useRef<ElementRef<typeof OrbitControls> | null>(null)
  const phiRef = useRef(phi)
  const ultimoAviso = useRef(0)
  const objetivo = useRef({ zoom: 1, centro: new THREE.Vector3() })
  const primera = useRef(true)
  const escenaDe = (id: string) => gltfs[URLS.indexOf(urlPublica(modeloPorId(id)!.glb))]!.scene

  useEffect(() => { onListo?.() }, [onListo])
  useEffect(() => { if (!andando) { phiRef.current = phi; invalidate() } }, [phi, andando, invalidate])

  const detalleA = est === 8
  // ---------- excavador A: grupos móviles y nodos colocados ----------
  const a = useMemo(() => {
    const grupos: Record<GrupoMovil, THREE.Group> = {
      fijo: new THREE.Group(), eje: new THREE.Group(), herramienta: new THREE.Group(), inclinacion: new THREE.Group(),
      barra: new THREE.Group(), polea: new THREE.Group(), pinon: new THREE.Group(), encoder: new THREE.Group(),
    }
    grupos.herramienta.add(grupos.inclinacion)
    grupos.inclinacion.rotation.z = LEAN * D2R
    const raiz = new THREE.Group()
    for (const k of ['fijo', 'eje', 'herramienta', 'barra', 'polea', 'pinon', 'encoder'] as const) raiz.add(grupos[k])
    const nodos: Nodo[] = []
    for (const c of EXC_A.montaje) {
      const modelo = modeloPorId(c.modelo)!
      const sc = escenaDe(c.modelo)
      const { afuera, m } = marco(c)
      const extra = new THREE.Vector3(...(c.extra ?? [0, 0, 0]))
      for (const nombre of c.nodos ?? modelo.piezas.map(p => p.nodo)) {
        const src = sc.getObjectByName(nombre)
        if (!src) continue
        const pieza = modelo.piezas.find(p => p.nodo === nombre)
        const res = !!resaltar && resaltar.modelo === c.modelo && resaltar.pos === pieza?.pos
        const mat = detalleA ? (res ? MAT.resaltado : MAT[pieza?.material ?? 'acero']) : (res ? MAT.resaltado : MAT_SILUETA)
        const o = clonar(src, mat, detalleA || res)
        const montado = new THREE.Vector3(...(pieza?.montado ?? [0, 0, 0])).add(extra)
        const explosionado = new THREE.Vector3(...(pieza?.explosionado ?? [0, 0, 0])).add(extra)
        o.position.copy(montado)
        m.add(o)
        nodos.push({ obj: o, montado, explosionado, pieza, modelo: c.modelo })
      }
      grupos[c.grupo].add(afuera)
    }
    // Biela de 408 con el amortiguador (fig. 87): solo su eje, punteado. El GLB de la fig. 87 es el explosionado en
    // una malla y no se arma: va en el despiece.
    const biela = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), lineaPunteada(detalleA ? '#2e75b6' : '#8b94a3'))
    raiz.add(biela)
    return { raiz, grupos, nodos, biela }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- escenaDe lee `gltfs`, que ya está en las dependencias
  }, [gltfs, detalleA, resaltar])

  // ---------- transporte: un carro con sus prismas y su pescado, clonado a lo largo de la línea ----------
  const detalleT = est === 0
  const unidades = useMemo(() => {
    const carro = modeloPorId('baader-142-carro')!, prisma = modeloPorId('baader-142-prisma')!
    const scC = escenaDe(carro.id), scP = escenaDe(prisma.id)
    const mat = (p: Pieza3D, modelo: string) => {
      if (resaltar && resaltar.modelo === modelo && resaltar.pos === p.pos) return MAT.resaltado
      return detalleT ? MAT[p.material] : MAT_SILUETA_BORDE
    }
    const unCarro = new THREE.Group()
    for (const p of carro.piezas) {
      if (p.soloExplosionado) continue
      const src = scC.getObjectByName(p.nodo)
      if (!src) continue
      const o = clonar(src, mat(p, carro.id), detalleT)
      o.position.set(...p.montado)
      if (p.rot) o.rotation.set(...(p.rot.map(d => d * D2R) as [number, number, number]))
      unCarro.add(o)
    }
    // Ejes del carro a lo largo de la cadena (Z del GLB → X del mecanismo); grapas sobre el eje del pescado.
    unCarro.rotation.y = Math.PI / 2
    unCarro.position.set(CX - 87.75, CARRO_TOP - 58.8, 84.5)
    const prismas = PRISMAS_TRAMO.map((deg, j) => {
      const g = new THREE.Group()
      for (const p of prisma.piezas) {
        const src = scP.getObjectByName(p.nodo.replace('{v}', String(deg)))
        if (!src) continue
        const o = clonar(src, mat(p, prisma.id), detalleT)
        o.position.set(...p.montado)
        g.add(o)
      }
      g.rotation.y = Math.PI / 2
      g.position.set(sX(OREJETAS[j]! + 0.5) + 22.5, PRISMA_Y, 83)
      return g
    })
    // Pescado: esquema (no es pieza de la máquina), translúcido, de cola hacia el carro.
    const perfil = [[2, -300], [35, -280], [55, -220], [62, -120], [58, 0], [FISH_R, ANUS], [36, 160], [20, 230], [12, 270], [2, 275]]
    const pez = new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), 28).rotateZ(-Math.PI / 2).scale(1, 1, 0.62), MAT_PEZ)
    pez.position.y = FISH_Y
    return UNIDADES.map(k => {
      const u = new THREE.Group()
      u.add(unCarro.clone(true), ...prismas.map(p => p.clone(true)), pez.clone())
      u.position.z = Z_PEZ
      u.userData.k = k
      return u
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- escenaDe lee `gltfs`
  }, [gltfs, detalleT, resaltar])

  // Cadena: aún sin modelo (fig. 148) → banda punteada a lo largo de la línea.
  const cadena = useMemo(() => ({ pos: [(X_MIN + X_MAX) / 2, CH_Y, Z_PEZ] as Vec3, tam: [X_MAX - X_MIN, 40, 40] as Vec3 }), [])

  // ---------- encuadre ----------
  const DIR = useMemo(() => new THREE.Vector3(-5.5, 3.0, 9).normalize(), [])
  useEffect(() => {
    // Caja a encuadrar en el marco del mecanismo; la escena refleja X.
    let lo: Vec3, hi: Vec3
    const h = HERRAMIENTAS_B142.find(x => x.est === est)
    if (!sola || !h) { lo = [X_MIN, CH_Y - 40, -300]; hi = [X_MAX, 460, Z_PEZ + 120] }
    else if (h.est === 8) { lo = [-520, CH_Y - 20, -360]; hi = [460, 480, Z_PEZ + 80] }
    else { lo = [h.x - 320, CARRO_TOP - 80, Z_PEZ - 260]; hi = [h.x + 320, Y_CAJA + CAJA.h / 2 + 80, Z_PEZ + 260] }
    if (sola && est === 0) { lo = [-700, CH_Y - 60, Z_PEZ - 200]; hi = [700, CARRO_TOP + 180, Z_PEZ + 200] }
    const der = new THREE.Vector3(0, 1, 0).cross(DIR).normalize(), arr = DIR.clone().cross(der)
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
    const c = new THREE.Vector3()
    for (let k = 0; k < 8; k++) {
      const q = new THREE.Vector3(-(k & 1 ? hi[0] : lo[0]), k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2])
      c.add(q)
      const u = q.dot(der), v = q.dot(arr)
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
    }
    c.multiplyScalar(1 / 8)
    objetivo.current.centro.copy(der.clone().multiplyScalar((u0 + u1) / 2).addScaledVector(arr, (v0 + v1) / 2).addScaledVector(DIR, c.dot(DIR)))
    objetivo.current.zoom = 0.94 * Math.min(size.width / (u1 - u0), size.height / (v1 - v0))
    invalidate()
  }, [est, sola, size.width, size.height, DIR, invalidate])

  useEffect(() => {
    const c = objetivo.current.centro
    camera.up.set(0, 1, 0)
    camera.position.copy(c).addScaledVector(DIR, 4000)
    controles.current?.target.copy(c)
    camera.lookAt(c)
    primera.current = true
    invalidate()
  }, [vista, camera, DIR, invalidate])

  useFrame((_, dt) => {
    const salto = primera.current || reducirMovimiento()
    const k = salto ? 1 : 1 - Math.exp(-dt * 8)
    let quieto = true
    // Con «reducir movimiento» el ciclo no arranca solo (la página lo deja detenido), pero «Andar» lo pide la persona.
    if (andando) {
      phiRef.current = (phiRef.current + dt * VEL) % 360
      quieto = false
      const t = performance.now()
      if (onPhi && t - ultimoAviso.current > 250) { ultimoAviso.current = t; onPhi(phiRef.current) }
    }
    const s = cicloExcavadorA(phiRef.current)
    const g = a.grupos
    g.eje.position.set(O[0], O[1], 0); g.eje.rotation.z = s.eje.rz * D2R
    g.herramienta.position.set(s.herramienta.x, s.herramienta.y, Z_HERRAMIENTA); g.herramienta.rotation.z = s.herramienta.rz * D2R
    g.barra.position.set(F[0], F[1], Z_BARRA); g.barra.rotation.z = s.barra.rz * D2R
    g.polea.position.set(S[0], S[1], 0); g.polea.rotation.z = s.polea * D2R
    g.pinon.position.set(PINON[0], PINON[1], 0); g.pinon.rotation.z = s.pinon * D2R
    g.encoder.position.set(ENCODER[0], ENCODER[1], 0); g.encoder.rotation.z = s.encoder * D2R
    const pts = a.biela.geometry.attributes.position as THREE.BufferAttribute
    pts.setXYZ(0, s.biela.k[0], s.biela.k[1], -90); pts.setXYZ(1, s.biela.q[0], s.biela.q[1], -90); pts.needsUpdate = true
    a.biela.computeLineDistances()
    for (const u of unidades) u.position.x = xcOf(s.phi) - (u.userData.k as number) * TRAVEL
    // Explosionado: solo la estación elegida en detalle (el A), con el corrimiento de su lámina.
    for (const n of a.nodos) {
      const d = explosionar && detalleA ? n.explosionado : n.montado
      if (n.obj.position.distanceTo(d) > 0.05) { n.obj.position.lerp(d, k); quieto = false } else n.obj.position.copy(d)
    }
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

  const visibleEst = (e: number) => !sola || e === est
  return (
    <>
      <hemisphereLight args={[0xffffff, 0x8a96aa, 1.5]} />
      <directionalLight position={[400, 800, 600]} intensity={2.2} />
      <group scale={[-1, 1, 1]}>
        <primitive object={a.raiz} visible={visibleEst(8)} />
        {unidades.map((u, i) => <primitive key={i} object={u} visible={!sola || est === 0 || est === 8} />)}
        {(!sola || est === 0) && <CajaFantasma pos={cadena.pos} tam={cadena.tam} elegida={est === 0} rotulo="Cadena" sub={est === 0 ? 'fig. 148 · en preparación' : 'fig. 148'} />}
        {HERRAMIENTAS_B142.filter(h => !h.figuras.length && visibleEst(h.est)).map(h => (
          <CajaFantasma key={h.est} pos={[h.x, Y_CAJA, Z_PEZ]} tam={[CAJA.w, CAJA.h, CAJA.d]} elegida={h.est === est}
            rotulo={String(h.est)} sub={sola || h.est === est ? `${h.corto} · ${rotuloFigs(h)}` : h.corto} />
        ))}
      </group>
      <OrbitControls ref={controles} makeDefault enableDamping={false} />
    </>
  )
}

export default function EscenaTallerB142(props: EscenaTallerProps) {
  return (
    <Canvas
      orthographic
      frameloop={props.andando ? 'always' : 'demand'}
      dpr={[1, 2]}
      camera={{ position: [0, 0, 4000], zoom: 0.2, near: 1, far: 20000 }}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      aria-label="Modelo 3D del taller de la BAADER 142"
    >
      <Escena {...props} />
    </Canvas>
  )
}
