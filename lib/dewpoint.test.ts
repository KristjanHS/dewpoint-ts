import { dewPoint, recommendation, dewPointGrid } from "./dewpoint";

describe("dewPoint", () => {
  it("matches a known reference value (~20 °C / 50 % RH ≈ 9.3 °C)", () => {
    expect(dewPoint(20, 50)).toBeCloseTo(9.3, 1);
  });

  it("equals the air temperature at 100 % RH", () => {
    expect(dewPoint(20, 100)).toBeCloseTo(20, 5);
  });
});

describe("recommendation", () => {
  it("recommends ventilation when indoor dew point is meaningfully higher (diff > 2)", () => {
    expect(recommendation(15, 10)).toBe(
      "Outdoor dew point is lower. Ventilate / run HRV."
    );
  });

  it("warns against ventilation when outdoor dew point is higher (diff < -2)", () => {
    expect(recommendation(10, 15)).toBe(
      "Outdoor dew point is higher. Keep HRV low to avoid moisture."
    );
  });

  it("reports minor impact when dew points are close (|diff| <= 2)", () => {
    expect(recommendation(12, 11)).toBe(
      "Dew points are close. Ventilation change has minor impact."
    );
  });

  // Boundaries are strict (> 2, < -2), so diff of exactly +/-2 is "close".
  it("treats diff of exactly +2 as close, not a ventilation trigger", () => {
    expect(recommendation(12, 10)).toBe(
      "Dew points are close. Ventilation change has minor impact."
    );
  });

  it("treats diff of exactly -2 as close, not a moisture warning", () => {
    expect(recommendation(10, 12)).toBe(
      "Dew points are close. Ventilation change has minor impact."
    );
  });
});

describe("dewPointGrid", () => {
  it("returns 8 temperatures (13..27 step 2) and 7 humidities (50..98 step 8)", () => {
    const { temperatures, humidities } = dewPointGrid();
    expect(temperatures).toEqual([13, 15, 17, 19, 21, 23, 25, 27]);
    expect(humidities).toEqual([50, 58, 66, 74, 82, 90, 98]);
  });

  it("produces a 7-row × 8-column grid (humidities × temperatures)", () => {
    const { grid } = dewPointGrid();
    expect(grid).toHaveLength(7);
    expect(grid.every((row) => row.length === 8)).toBe(true);
  });

  it("rounds every grid value to at most 1 decimal place", () => {
    const { grid } = dewPointGrid();
    for (const row of grid) {
      for (const value of row) {
        expect(Number(value.toFixed(1))).toBe(value);
      }
    }
  });

  // Plotly draws each tile half a step either side of its centre.
  const extent = (c: number[]) => [
    c[0] - (c[1] - c[0]) / 2,
    c[c.length - 1] + (c[c.length - 1] - c[c.length - 2]) / 2,
  ];
  const expectCovered = (centres: number[], values: number[]) => {
    const [lo, hi] = extent(centres);
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(lo);
      expect(v).toBeLessThanOrEqual(hi);
    }
  };

  it("covers a cold outdoor reading with tiles", () => {
    const { temperatures, humidities } = dewPointGrid(
      { temp: 22, rh: 50 },
      { temp: 4.9, rh: 85 }
    );
    expectCovered(temperatures, [22, 4.9]);
    expectCovered(humidities, [50, 85]);
  });

  it("covers a dry indoor reading (RH 25 %)", () => {
    const { humidities } = dewPointGrid({ temp: 22, rh: 25 }, { temp: 15, rh: 60 });
    expectCovered(humidities, [25, 60]);
  });

  it("covers extreme temperatures within the column cap", () => {
    const { temperatures } = dewPointGrid({ temp: 35, rh: 50 }, { temp: -25, rh: 60 });
    expectCovered(temperatures, [35, -25]);
    expect(temperatures.length).toBeLessThanOrEqual(16);
  });

  it("still gives a real grid when both readings are identical", () => {
    const { temperatures, humidities } = dewPointGrid(
      { temp: 20, rh: 55 },
      { temp: 20, rh: 55 }
    );
    expect(temperatures.length).toBeGreaterThanOrEqual(8);
    expect(humidities.length).toBeGreaterThanOrEqual(6);
    expectCovered(temperatures, [20]);
    expectCovered(humidities, [55]);
  });

  it.each([
    [0, 0],
    [0, 100],
  ])(
    "keeps humidity centres in [0, 100], uniformly spaced, with every value finite (RH %d / %d)",
    (indoorRh, outdoorRh) => {
      const { humidities, grid } = dewPointGrid(
        { temp: 22, rh: indoorRh },
        { temp: 5, rh: outdoorRh }
      );
      expect(humidities[0]).toBeGreaterThanOrEqual(0);
      expect(humidities[humidities.length - 1]).toBeLessThanOrEqual(100);
      const step = humidities[1] - humidities[0];
      expect(step).toBeGreaterThan(0);
      for (let i = 1; i < humidities.length; i++) {
        expect(humidities[i] - humidities[i - 1]).toBeCloseTo(step, 9);
      }
      expect(grid.flat().every((v) => Number.isFinite(v))).toBe(true);
    }
  );

  it.each([
    [0, 0],
    [0, 5],
    [0.4, 1],
    [100, 100],
  ])("covers both readings at the RH clamp (RH %d / %d)", (indoorRh, outdoorRh) => {
    const { humidities } = dewPointGrid(
      { temp: 22, rh: indoorRh },
      { temp: 5, rh: outdoorRh }
    );
    expectCovered(humidities, [indoorRh, outdoorRh]);
  });

  it("sizes the grid as humidities × temperatures for a dynamic range", () => {
    const { temperatures, humidities, grid } = dewPointGrid(
      { temp: 22, rh: 50 },
      { temp: -8, rh: 90 }
    );
    expect(temperatures[0]).toBeLessThan(0);
    expect(grid).toHaveLength(humidities.length);
    expect(grid.every((row) => row.length === temperatures.length)).toBe(true);
  });

  it("falls back to the default grid on a non-finite reading", () => {
    const { temperatures, humidities } = dewPointGrid(
      { temp: NaN, rh: 50 },
      { temp: 4.9, rh: 85 }
    );
    expect(temperatures).toEqual([13, 15, 17, 19, 21, 23, 25, 27]);
    expect(humidities).toEqual([50, 58, 66, 74, 82, 90, 98]);
  });

  it("falls back to the default grid on a non-finite humidity", () => {
    const { temperatures, humidities } = dewPointGrid(
      { temp: 22, rh: NaN },
      { temp: 4.9, rh: 85 }
    );
    expect(temperatures).toEqual([13, 15, 17, 19, 21, 23, 25, 27]);
    expect(humidities).toEqual([50, 58, 66, 74, 82, 90, 98]);
  });

  it("falls back to the default grid on an infinite temperature", () => {
    const { temperatures, humidities } = dewPointGrid(
      { temp: Infinity, rh: 50 },
      { temp: 4.9, rh: 85 }
    );
    expect(temperatures).toEqual([13, 15, 17, 19, 21, 23, 25, 27]);
    expect(humidities).toEqual([50, 58, 66, 74, 82, 90, 98]);
  });
});
