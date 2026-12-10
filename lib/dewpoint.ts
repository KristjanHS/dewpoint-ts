export function dewPoint(tempC: number, rh: number): number {
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(rh / 100) + (a * tempC) / (b + tempC);
  return (b * alpha) / (a - alpha);
}

export function recommendation(indoorDew: number, outdoorDew: number): string {
  const diff = indoorDew - outdoorDew;
  if (diff > 2) return "Outdoor dew point is lower. Ventilate / run HRV.";
  if (diff < -2) return "Outdoor dew point is higher. Keep HRV low to avoid moisture.";
  return "Dew points are close. Ventilation change has minor impact.";
}

export type Reading = { temp: number; rh: number };

const TEMP_AXIS = { margin: 2, minSpan: 8, maxTiles: 16, min: -Infinity, max: Infinity };
const RH_AXIS = { margin: 5, minSpan: 20, maxTiles: 12, min: 0, max: 100 };
const RH_FLOOR = 1;

// Tile centres covering every value plus a margin, on the smallest 1/2/5×10^k step within maxTiles.
function axisCentres(values: number[], axis: typeof TEMP_AXIS): number[] {
  const clamped = values.map((v) => Math.min(axis.max, Math.max(axis.min, v)));
  let lo = Math.min(...clamped) - axis.margin;
  let hi = Math.max(...clamped) + axis.margin;
  const pad = (axis.minSpan - (hi - lo)) / 2;
  if (pad > 0) {
    lo -= pad;
    hi += pad;
  }
  lo = Math.max(axis.min, lo);
  hi = Math.min(axis.max, hi);
  for (let magnitude = 1; ; magnitude *= 10) {
    for (const step of [magnitude, 2 * magnitude, 5 * magnitude]) {
      const first = Math.floor(lo / step);
      const count = Math.ceil(hi / step) - first + 1;
      if (count <= axis.maxTiles) {
        return Array.from({ length: count }, (_, i) => (first + i) * step);
      }
    }
  }
}

export function dewPointGrid(indoor?: Reading, outdoor?: Reading) {
  let temperatures = Array.from({ length: 8 }, (_, i) => 13 + i * 2);
  let humidities = Array.from({ length: 7 }, (_, i) => 50 + i * 8);
  if (
    indoor &&
    outdoor &&
    [indoor.temp, indoor.rh, outdoor.temp, outdoor.rh].every(Number.isFinite)
  ) {
    temperatures = axisCentres([indoor.temp, outdoor.temp], TEMP_AXIS);
    humidities = axisCentres([indoor.rh, outdoor.rh], RH_AXIS);
  }
  // RH 0 has no dew point (log 0): the tile keeps its centre, its value is taken at the floor.
  const grid = humidities.map((rh) =>
    temperatures.map((t) => Number(dewPoint(t, Math.max(RH_FLOOR, rh)).toFixed(1)))
  );
  return { temperatures, humidities, grid };
}
