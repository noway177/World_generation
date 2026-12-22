import { random } from './math'
export const initial = {
  seed: 734,
  size: 80,
  margin: 24,
  count: 30,
  paths: 3,
  spacing: 6.4,
  track: 0.56,
  gauge: 2.9,
  width: 3,
  length: 6,
  stumps: 50,
  season: 'juin',
  rain: 0.62,
  age: 10,
  years: 0,
  moisture: 0.54,
  stones: 1,
  slash: 1,
  plants: 1,
  tint: 0,
  // Point de référence régional pour la lumière, sans géoréférencement de la parcelle.
  latitude: 48,
  longitude: -72,
  utcOffset: -4,
  hour: 10.5,
  azimuth: null as number | null,
  elevation: null as number | null,
}
export type Config = typeof initial
export const seasons: Record<string, number> = {
  avril: 110,
  mai: 140,
  juin: 171,
  juillet: 201,
  août: 231,
  septembre: 263,
}
export function resolve(c: Config) {
  const r = random(c.seed + 314)
  if (
    !Object.hasOwn(seasons, c.season) ||
    Object.values(c).some((x) => typeof x === 'number' && !Number.isFinite(x))
  )
    throw Error('Configuration invalide')
  if (
    [c.seed, c.count, c.stumps, c.paths, c.years, c.age].some((x) => !Number.isInteger(x)) ||
    c.count < 1 ||
    c.count > 254 ||
    c.paths < 2 ||
    c.paths > 5 ||
    c.size < 40 ||
    c.size > 160 ||
    c.margin < 10 ||
    c.margin > 80 ||
    c.track <= 0 ||
    c.gauge - c.track < 1.4 ||
    c.length < 2 ||
    c.width < 1 ||
    c.age < 1 ||
    c.age > 30 ||
    c.years < 0 ||
    c.years > 6 ||
    c.stumps < 0
  )
    throw Error('Paramètre de terrain hors limites')
  return { ...c, years: c.years || Math.floor(r(1, 7)) }
}
