import './ui.css'
import {
  createIcons,
  CircleHelp,
  Download,
  ChevronDown,
  Drone,
  Camera,
  Box,
  FileJson,
  Trees,
  SlidersHorizontal,
  Shuffle,
  RefreshCw,
  Scan,
  ScanLine,
  PersonStanding,
  Plus,
  Minus,
  LocateFixed,
  Maximize,
  Monitor,
  X,
} from 'lucide'
import { clamp } from './world/math'
import { type Config } from './world/config'
import { type Flight } from './camera'
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const input = (id: string) => el<HTMLInputElement>(id)
export const select = (id: string) => el<HTMLSelectElement>(id)
export const on = (id: string, fn: () => void) => (el(id).onclick = fn)
function boundedValue(x: HTMLInputElement) {
  if (!x.value) x.value = x.defaultValue
  const min = x.min ? Number(x.min) : Number.MIN_SAFE_INTEGER
  const max = x.max ? Number(x.max) : Number.MAX_SAFE_INTEGER
  let value = clamp(x.valueAsNumber, min, max)
  if (x.step !== 'any') {
    const step = Number(x.step || 1)
    const base = Number(x.min || 0)
    value = Number((base + Math.round((value - base) / step) * step).toFixed(6))
  }
  x.value = String(value)
  return value
}
export const num = (id: string) => boundedValue(input(id))
export const fmt = (n: number) => n.toLocaleString('fr-CA', { maximumFractionDigits: 1 })
export const text = (id: string, s: string) => (el(id).textContent = s)
export function error(e: unknown) {
  el('error').hidden = false
  text('error', e instanceof Error ? e.message : String(e))
}
export function toolbar() {
  createIcons({
    icons: {
      CircleHelp,
      Download,
      ChevronDown,
      Drone,
      Camera,
      Box,
      FileJson,
      Trees,
      SlidersHorizontal,
      Shuffle,
      RefreshCw,
      Scan,
      ScanLine,
      PersonStanding,
      Plus,
      Minus,
      LocateFixed,
      Maximize,
      Monitor,
      X,
    },
  })
  on('error', () => (el('error').hidden = true))
  on('help', () => el<HTMLDialogElement>('instructions').showModal())
  document
    .querySelectorAll<HTMLButtonElement>('.close')
    .forEach((b) => (b.onclick = () => b.closest('dialog')!.close()))
  on('export', () => (el('exports').hidden = !el('exports').hidden))
  document.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('#export')) el('exports').hidden = true
  })
  on('expand', () =>
    document.fullscreenElement ? document.exitFullscreen() : el('viewport').requestFullscreen()
  )
  on('random', () => (input('seed').value = String(Math.floor(Math.random() * 1000000))))
}
type Field = string | [string, string, number, number, number?]
const terrainFields: Field[] = [
  'Scarification',
  ['paths', 'Passages de la machine', 2, 5],
  ['spacing', 'Espacement nominal (m)', 4, 18, 0.1],
  ['gauge', 'Entraxe des chenilles (m)', 2.4, 4, 0.05],
  ['track', 'Largeur de chenille (m)', 0.3, 1, 0.01],
  ['length', 'Longueur des poquets (m)', 3, 8, 0.1],
  ['width', 'Largeur latérale (m)', 1.6, 4, 0.1],
  ['age', 'Âge des poquets (jours)', 1, 30],
  'Milieu',
  ['years', 'Années après feu (0 = aléatoire)', 0, 6],
  ['stumps', 'Souches', 0, 150],
  ['rain', 'Pluviométrie relative', 0, 1, 0.01],
  ['moisture', 'Humidité relative', 0.1, 1, 0.01],
  ['plants', 'Densité de végétation', 0, 2, 0.05],
  ['tint', 'Décalage de teinte', -0.1, 0.1, 0.005],
  ['stones', 'Abondance de pierres', 0, 2, 0.05],
  ['slash', 'Densité de débris', 0, 2, 0.05],
  ['margin', 'Marge de terrain (m)', 10, 80],
  'Éclairage',
  ['latitude', 'Latitude (°)', -80, 80, 0.01],
  ['longitude', 'Longitude (°)', -180, 180, 0.01],
  ['utcOffset', 'Décalage UTC (h)', -12, 14, 0.5],
  ['hour', 'Heure décimale locale', 5, 21, 0.1],
  ['azimuth', 'Azimut (°) · vide = auto', 0, 360, 0.1],
  ['elevation', 'Hauteur (°) · vide = auto', 5, 90, 0.1],
]
const flightFields: Field[] = [
  'Trajectoire',
  ['agl', 'Hauteur au départ (m)', 5, 140, 0.5],
  ['lines', 'Lignes', 1, 30],
  ['shots', 'Clichés par ligne', 1, 60],
  ['along', 'Recouvrement longitudinal', 0, 0.99, 0.01],
  ['across', 'Recouvrement latéral', 0, 0.99, 0.01],
  'Caméra rectifiée · pixels',
  ['width', 'Largeur', 64, 10000],
  ['height', 'Hauteur', 64, 10000],
  ['fx', 'Focale horizontale', 1, 40000, 0],
  ['fy', 'Focale verticale', 1, 40000, 0],
  ['cx', 'Point principal X', 0, 10000, 0],
  ['cy', 'Point principal Y', 0, 10000, 0],
]
export function dialog(
  terrain: boolean,
  c: Config,
  f: Flight,
  submit: (a: Record<string, number | null>, file: File | undefined) => void
) {
  const d = el<HTMLDialogElement>('params'),
    fields = terrain ? terrainFields : flightFields
  const vals: Record<string, unknown> = terrain ? c : { ...f, ...f.k }
  d.querySelector('h2 span')!.textContent = terrain ? 'Paramètres du terrain' : 'Plan de vol'
  el('fields').replaceChildren()
  for (const row of fields) {
    if (typeof row === 'string') {
      const h = document.createElement('h3')
      h.textContent = row
      el('fields').append(h)
      continue
    }
    const [key, label, min, max, step = 1] = row
    const l = document.createElement('label'),
      x = document.createElement('input')
    l.className = 'row'
    l.textContent = label
    x.name = key
    x.type = 'number'
    x.step = step ? String(step) : 'any'
    x.required = !['azimuth', 'elevation'].includes(key)
    x.min = String(min)
    x.max = String(max)
    x.defaultValue = String(vals[key] ?? '')
    l.append(x)
    el('fields').append(l)
  }
  if (!terrain)
    el('fields').insertAdjacentHTML(
      'beforeend',
      '<h3>Importer des poses (JSON local)</h3><input id="file" type="file" accept=".json"><p>Un fichier de poses remplace la grille du vol. Le format WebODM avec origine locale est décrit dans le guide.</p>'
    )
  el<HTMLFormElement>('form').onsubmit = (e) => {
    e.preventDefault()
    const values = Object.fromEntries(
      [...el('fields').querySelectorAll<HTMLInputElement>('input[type=number]')].map((x) => [
        x.name,
        x.value === '' && !x.required ? null : boundedValue(x),
      ])
    )
    if (!el<HTMLFormElement>('form').reportValidity()) return
    d.close()
    submit(values, terrain ? undefined : input('file').files?.[0])
  }
  d.showModal()
  el('fields').scrollTop = 0
}
