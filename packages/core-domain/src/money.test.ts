import { describe, it, expect } from "vitest";
import { allocate, allocateEqual, sum } from "./money.js";

describe("allocateEqual", () => {
  it("splits evenly when divisible", () => {
    expect(allocateEqual(900, 3)).toEqual([300, 300, 300]);
  });

  it("front-loads the remainder deterministically", () => {
    expect(allocateEqual(10, 3)).toEqual([4, 3, 3]);
    expect(sum(allocateEqual(10, 3))).toBe(10);
  });

  it("handles count of 1", () => {
    expect(allocateEqual(642200, 1)).toEqual([642200]);
  });

  it("returns empty for non-positive count", () => {
    expect(allocateEqual(100, 0)).toEqual([]);
  });
});

describe("allocate (largest remainder)", () => {
  it("distributes proportionally and sums exactly to total", () => {
    const parts = allocate(33800, [490000, 250000]);
    expect(sum(parts)).toBe(33800);
    // 490000-weighted bucket should get the larger share
    expect(parts[0]).toBeGreaterThan(parts[1]!);
  });

  it("never loses a unit to rounding", () => {
    const parts = allocate(100, [1, 1, 1]); // 33.33 each
    expect(sum(parts)).toBe(100);
    expect(parts).toEqual([34, 33, 33]);
  });

  it("falls back to equal split when all weights are zero", () => {
    expect(allocate(10, [0, 0, 0])).toEqual([4, 3, 3]);
  });

  it("returns empty for no buckets", () => {
    expect(allocate(100, [])).toEqual([]);
  });

  it("rejects negative weights", () => {
    expect(() => allocate(100, [-1, 2])).toThrow();
  });

  it("handles a zero total", () => {
    expect(allocate(0, [5, 5])).toEqual([0, 0]);
  });
});
