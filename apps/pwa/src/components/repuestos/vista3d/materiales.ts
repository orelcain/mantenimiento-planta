/**
 * Materiales del estilo «dibujo técnico» compartidos por el visor de una pieza (Repuestos) y el taller de la
 * BAADER 142 (Aprendizaje): relleno toon claro de 3 tonos, tinta precalculada del GLB y el acento de la app
 * para la pieza resaltada. Trae three: solo lo importan módulos de carga diferida.
 */
import * as THREE from 'three'
import type { Pieza3D } from '@/data/modelos3d'

export const TINTA = '#161b26'
export const COLOR: Record<Pieza3D['material'] | 'resaltado', string> = {
  cuerpo: '#eef0ec', // plástico blanco (foto de planta)
  acero: '#c3ccd8',
  oscuro: '#a4afbe',
  resaltado: '#5aa0dc', // acento de la app, para la posición pedida
}

// Rampa de 3 tonos: sombreado plano de «dibujo coloreado a mano».
export const rampa = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1)
rampa.minFilter = rampa.magFilter = THREE.NearestFilter
rampa.needsUpdate = true
export const toon = (hex: string, extra: THREE.MeshToonMaterialParameters = {}) =>
  new THREE.MeshToonMaterial({ color: hex, gradientMap: rampa, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...extra })

/** Ruta de un archivo de `public/` con la base de la app. */
export const urlPublica = (ruta: string) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${ruta}`

export const reducirMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
