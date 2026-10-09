import { describe, it, expect } from "vitest"
import {
  formatDualDate,
  formatEthiopian,
  gregorianToJDN,
  toEthiopian,
} from "@/lib/ethiopian-date"

// Anchors computed from the Ethiopian calendar definition (Meskerem 1 = the
// Ethiopian New Year). If the epoch offset regresses, these fail loudly.
const ANCHORS: [string, string][] = [
  ["2026-09-11", "መስከረም 1, 2019 ዓ.ም"], // Ethiopian New Year
  ["2026-09-10", "ጳጉሜ 5, 2018 ዓ.ም"], // last day of the E.C. 2018 short month
  ["2026-10-10", "መስከረም 30, 2019 ዓ.ም"],
  ["2027-01-01", "ታኅሣሥ 23, 2019 ዓ.ም"],
  ["2024-09-11", "መስከረም 1, 2017 ዓ.ም"],
]

describe("Ethiopian calendar conversion", () => {
  it.each(ANCHORS)("converts %s to %s", (gregorian, ethiopian) => {
    expect(formatEthiopian(gregorian)).toBe(ethiopian)
  })

  it("produces a valid month/day range for every day of a year", () => {
    const start = Date.UTC(2026, 0, 1)
    for (let i = 0; i < 365; i++) {
      const eth = toEthiopian(new Date(start + i * 86_400_000))
      expect(eth).not.toBeNull()
      expect(eth!.month).toBeGreaterThanOrEqual(1)
      expect(eth!.month).toBeLessThanOrEqual(13)
      expect(eth!.day).toBeGreaterThanOrEqual(1)
      expect(eth!.day).toBeLessThanOrEqual(30)
    }
  })

  it("shows the Gregorian date first and the E.C. date alongside", () => {
    expect(formatDualDate("2026-10-10")).toBe("Oct 10, 2026 · መስከረም 30, 2019 ዓ.ም")
  })

  it("returns a placeholder for missing or invalid dates instead of guessing", () => {
    expect(formatEthiopian(null)).toBe("—")
    expect(formatEthiopian(undefined)).toBe("—")
    expect(formatEthiopian("not-a-date")).toBe("—")
    expect(formatDualDate("")).toBe("—")
  })

  it("computes the Julian Day Number for a known date", () => {
    // JDN 2451545 = 2000-01-01 (Gregorian).
    expect(gregorianToJDN(2000, 1, 1)).toBe(2451545)
  })
})
