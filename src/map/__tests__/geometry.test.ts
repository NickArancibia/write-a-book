import { describe, expect, it } from "vitest";
import { anchorOf, applyAffine, area, assignColors, bbox, emptySpot, generateLandmass, insertSharedVertex, jaggedEdge, labelPoint, moveSharedVertex, neighbors, placeLandmass, pointInPolygon, removeSharedVertex, rotateAround, scaleAround, simplify, smoothPath, splitNatural, splitPolygon, transformRegions, translate, unionRings, type Poly, type RegionGeometry } from "../geometry";

const square: Poly = [[0, 0], [1000, 0], [1000, 600], [0, 600]];
// "C" shape (concave)
const cShape: Poly = [[0, 0], [900, 0], [900, 200], [300, 200], [300, 500], [900, 500], [900, 700], [0, 700]];

describe("splitPolygon", () => {
  it("splits into N parts that cover the whole without overlapping", () => {
    const cells = splitPolygon(square, 10, 42);
    expect(cells).toHaveLength(10);
    const total = cells.reduce((s, c) => s + area(c), 0);
    expect(total).toBeCloseTo(area(square), -1);
    // similar sizes thanks to the relaxation
    const areas = cells.map(area);
    expect(Math.max(...areas) / Math.min(...areas)).toBeLessThan(3);
  });

  it("is deterministic with the same seed and changes with another", () => {
    const a = splitPolygon(square, 6, 7);
    expect(splitPolygon(square, 6, 7)).toEqual(a);
    expect(splitPolygon(square, 6, 8)).not.toEqual(a);
  });

  it("leaves no gaps in concave outlines", () => {
    const cells = splitPolygon(cShape, 8, 3);
    const total = cells.reduce((s, c) => s + area(c), 0);
    expect(total / area(cShape)).toBeGreaterThan(0.999);
    for (const c of cells) expect(pointInPolygon(labelPoint(c), cShape)).toBe(true);
  });

  it("neighbors share exact vertices", () => {
    const cells = splitPolygon(square, 5, 11).map((points, i) => ({ id: String(i), points }));
    const adj = neighbors(cells, 0.001);
    const links = [...adj.values()].reduce((s, set) => s + set.size, 0);
    expect(links).toBeGreaterThanOrEqual(8); // 5 cells in a rectangle: at least 4 shared edges
  });
});

describe("editing with shared edges", () => {
  const regions: RegionGeometry[] = [
    { id: "A", points: [[0, 0], [100, 0], [100, 100], [0, 100]] },
    { id: "B", points: [[100, 0], [200, 0], [200, 100], [100, 100]] },
  ];

  it("moving a shared vertex moves the neighbor's too", () => {
    const out = moveSharedVertex(regions, [100, 0], [120, -10]);
    expect(out[0].points[1]).toEqual([120, -10]);
    expect(out[1].points[0]).toEqual([120, -10]);
  });

  it("inserting a vertex on a shared edge adds it to both", () => {
    const out = insertSharedVertex(regions, [100, 0], [100, 100], [110, 50]);
    expect(out[0].points).toContainEqual([110, 50]);
    expect(out[1].points).toContainEqual([110, 50]);
    expect(out[0].points).toHaveLength(5);
  });

  it("removing a vertex respects the minimum of 3", () => {
    const tri: RegionGeometry[] = [{ id: "T", points: [[0, 0], [10, 0], [0, 10]] }];
    expect(removeSharedVertex(tri, [10, 0])[0].points).toHaveLength(3);
    expect(removeSharedVertex(regions, [100, 0])[0].points).toHaveLength(3);
  });

  it("neighbors get different colors", () => {
    const cells = splitPolygon(square, 8, 5).map((points, i) => ({ id: String(i), points }));
    const adj = neighbors(cells, 0.001);
    const colors = assignColors(cells.map((c) => c.id), adj, ["a", "b", "c", "d", "e", "f"]);
    for (const [id, set] of adj) for (const n of set) expect(colors.get(id)).not.toBe(colors.get(n));
  });
});

describe("natural borders", () => {
  it("an irregular border is the same seen from both regions", () => {
    const ab = jaggedEdge([0, 0], [300, 40], 0.7, 9);
    const ba = jaggedEdge([300, 40], [0, 0], 0.7, 9);
    expect(ab.length).toBeGreaterThan(8);
    expect(ba).toEqual([...ab].reverse());
    expect(jaggedEdge([0, 0], [300, 40], 0, 9)).toEqual([]);
  });

  it("the natural split covers the whole and neighbors still share the border", () => {
    const cells = splitNatural(square, 7, 21, { roughness: 0.8 });
    expect(cells).toHaveLength(7);
    const total = cells.reduce((s, c) => s + area(c), 0);
    expect(Math.abs(total - area(square)) / area(square)).toBeLessThan(0.01);
    const shapes = cells.map((points, i) => ({ id: String(i), points }));
    const adj = neighbors(shapes, 0.01);
    expect([...adj.values()].reduce((s, x) => s + x.size, 0)).toBeGreaterThanOrEqual(12);
    // edges with more vertices than straight ones
    expect(cells.reduce((s, c) => s + c.length, 0)).toBeGreaterThan(splitNatural(square, 7, 21).reduce((s, c) => s + c.length, 0) * 3);
  });

  it("'varied sizes' gives more uneven parts than 'even'", () => {
    const spread = (cs: Poly[]) => { const a = cs.map(area); return Math.max(...a) / Math.min(...a); };
    let variedWins = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      if (spread(splitNatural(square, 8, seed, { even: false })) > spread(splitNatural(square, 8, seed, { even: true }))) variedWins++;
    }
    expect(variedWins).toBeGreaterThanOrEqual(4);
  });
});

describe("generateLandmass", () => {
  it("generates an outline inside the canvas, different per seed and splittable", () => {
    const a = generateLandmass(1600, 1000, 1);
    expect(a.length).toBeGreaterThan(100);
    for (const [x, y] of a) { expect(x).toBeGreaterThanOrEqual(12); expect(x).toBeLessThanOrEqual(1588); expect(y).toBeLessThanOrEqual(988); }
    expect(area(a)).toBeGreaterThan(1600 * 1000 * 0.15);
    expect(generateLandmass(1600, 1000, 2)).not.toEqual(a);
    const cells = splitNatural(a, 10, 4, { roughness: 0.5 });
    expect(cells.length).toBe(10);
    expect(cells.reduce((s, c) => s + area(c), 0) / area(a)).toBeGreaterThan(0.97);
  });
});

describe("simplify", () => {
  it("removes nearly collinear points and keeps the corners", () => {
    const line = Array.from({ length: 50 }, (_, i) => [i * 2, (i % 2) * 0.3] as [number, number]);
    const corner: [number, number][] = [...line, [100, 50], [100, 100]];
    const s = simplify(corner, 1);
    expect(s.length).toBeLessThanOrEqual(5);
    expect(s).toContainEqual([100, 100]);
  });
});

describe("transformations", () => {
  const sq: Poly = [[0, 0], [100, 0], [100, 100], [0, 100]];

  it("moves, scales from an anchor and rotates around the center", () => {
    expect(applyAffine(sq, translate(10, -5))[0]).toEqual([10, -5]);
    const scaled = applyAffine(sq, scaleAround(2, 2, [0, 0]));
    expect(bbox(scaled)).toEqual({ minX: 0, minY: 0, maxX: 200, maxY: 200 });
    const rotated = applyAffine(sq, rotateAround(Math.PI / 2, [50, 50]));
    expect(bbox(rotated)).toEqual({ minX: 0, minY: 0, maxX: 100, maxY: 100 });
    expect(rotated[0]).toEqual([100, 0]);
  });

  it("transforms only the given regions (and together, without splitting borders)", () => {
    const regs = [
      { id: "A", points: sq },
      { id: "B", points: applyAffine(sq, translate(100, 0)) },
      { id: "C", points: applyAffine(sq, translate(500, 0)) },
    ];
    const out = transformRegions(regs, new Set(["A", "B"]), translate(0, 50));
    expect(out[0].points[1]).toEqual(out[1].points[0]); // the shared edge stays shared
    expect(out[2].points).toEqual(regs[2].points);
  });
});

describe("emptySpot", () => {
  it("places a new island away from what is drawn and inside the canvas", () => {
    const continent = generateLandmass(1600, 1000, 3, 0.5, { cx: 500, cy: 500, rx: 380, ry: 380 });
    const { center: [cx, cy], free } = emptySpot(1600, 1000, [continent], 150, 120);
    expect(free).toBe(true);
    expect(cx - 150).toBeGreaterThanOrEqual(0);
    expect(cx + 150).toBeLessThanOrEqual(1600);
    expect(cy + 120).toBeLessThanOrEqual(1000);
    expect(cx - 150).toBeGreaterThan(bbox(continent).maxX); // to the right of the continent
    expect(emptySpot(1600, 1000, [], 100, 100).center).toEqual([800, 500]);
  });

  it("if there is no room, grows the canvas to the right instead of overlapping", () => {
    const big = generateLandmass(1600, 1000, 3, 0.5);
    const { center, width } = placeLandmass(1600, 1000, [big], 176, 110);
    expect(width).toBeGreaterThan(1600);
    expect(center[0] - 176).toBeGreaterThan(bbox(big).maxX);
    expect(center[0] + 176).toBeLessThanOrEqual(width);
  });
});

describe("unionRings", () => {
  it("the outline of adjoining provinces is a single piece; if one moves away, it is two", () => {
    const a: Poly = [[0, 0], [100, 0], [100, 100], [0, 100]];
    const b: Poly = [[100, 0], [200, 0], [200, 100], [100, 100]];
    const joined = unionRings([a, b]);
    expect(joined).toHaveLength(1);
    expect(area(joined[0])).toBeCloseTo(20000);
    const far = unionRings([a, applyAffine(b, translate(500, 0))]);
    expect(far).toHaveLength(2);
  });
});

describe("lines and anchors", () => {
  it("the curve passes through the endpoints and a line's anchor is its midpoint", () => {
    const line: Poly = [[0, 0], [100, 0], [100, 100]];
    const d = smoothPath(line);
    expect(d.startsWith("M0,0")).toBe(true);
    expect(d.endsWith("100,100")).toBe(true);
    expect(anchorOf("line", line)).toEqual([100, 0]);
    expect(anchorOf("point", [[5, 6]])).toEqual([5, 6]);
  });
});

describe("labelPoint with holes", () => {
  it("the label avoids a forest in the middle of the province", () => {
    const prov: Poly = [[0, 0], [400, 0], [400, 300], [0, 300]];
    const forest: Poly = [[120, 90], [280, 90], [280, 210], [120, 210]];
    const plain = labelPoint(prov);
    expect(pointInPolygon(plain, forest)).toBe(true);
    const avoided = labelPoint(prov, [forest]);
    expect(pointInPolygon(avoided, forest)).toBe(false);
    expect(pointInPolygon(avoided, prov)).toBe(true);
  });
});
