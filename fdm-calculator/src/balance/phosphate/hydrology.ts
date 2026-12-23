import Decimal from "decimal.js"

/** Thickness of a slice of the PLEASE profile (cm). */
export const DZ = 5

/** Depth of the profile below the deepest drainage base (cm): no lateral flow deeper (PLEASE). */
const PROFILE_BELOW_BASE = 100

/**
 * Drainage resistance of the shallow system (trenches) relative to the deep system (ditches or
 * drains): r2 / r1 = 1.4 · L2 / L1 = 1.4 · 0.25. Both resistances are proportional to the spacing
 * (r1 = γ · L1, r2 = 1.4 · γ · L2; Ernst 1978, ratio 1.2–1.6), and the trench spacing is taken as 25 %
 * of the ditch spacing (Schoumans et al. 2013, Eq. 12 and the application to the Schuitenbeek). A
 * ratio of 1.2–1.6 changes the load by 0 % (Schoumans et al. 2013, Table 2).
 */
const R_SHALLOW = new Decimal(0.35)

/**
 * Part of the year (%) over which the duration line is sampled: 0.5–11.5 months, the valid range
 * of the duration line in PLEASE (Schoumans et al. 2013, Eq. 13). The wettest half month is the
 * separate term `WET_*` (Eq. 14); in the driest half month the lateral flux is negligible.
 */
const F_MIN = (0.5 / 12) * 100
const F_MAX = (11.5 / 12) * 100
/** Sampling step of the duration line (% of the year). */
const F_STEP = 0.5

/**
 * Discharge in the wettest half month (mm), above GHG: 5 + 45 · e^(−0.015 · GHG) (Schoumans et al.
 * 2013, Eq. 14; 30 mm at a GHG of 40 cm, for flat land).
 */
const WET_BASE = new Decimal(5)
const WET_EXTRA = new Decimal(45)
const WET_DECLINE = new Decimal(0.015)

/**
 * Groundwater depth (cm below surface) that the groundwater stands above during f % of the year: the
 * duration line of van der Sluijs (1982) in the form of Schoumans et al. (2013, Eq. 13), with the
 * duration D = 12 · f / 100 months. Small f gives a depth near GHG, large f a depth near GLG.
 *
 * h(f) = β0 + β1 · GHG + β2 · GLG
 * β0 = 8.9 + 0.123 f − 1.713·10⁻² f² + 1.535·10⁻⁴ f³
 * β1 = 0.97 + 1.6·10⁻³ f − 2.28·10⁻⁴ f² + 1.02·10⁻⁶ f³
 * β2 = −0.23 + 1.47·10⁻² f
 *
 * @param f - Part of the year (%).
 * @param ghg - Mean highest groundwater level (cm below surface).
 * @param glg - Mean lowest groundwater level (cm below surface).
 * @returns The groundwater depth (cm below surface).
 */
export function groundwaterDepthAtPercentile(f: Decimal, ghg: Decimal, glg: Decimal): Decimal {
  const b0 = new Decimal(8.9)
    .add(f.times(0.123))
    .sub(f.pow(2).times(1.713e-2))
    .add(f.pow(3).times(1.535e-4))
  const b1 = new Decimal(0.97)
    .add(f.times(1.6e-3))
    .sub(f.pow(2).times(2.28e-4))
    .add(f.pow(3).times(1.02e-6))
  const b2 = new Decimal(-0.23).add(f.times(1.47e-2))
  return b0.add(b1.times(ghg)).add(b2.times(glg))
}

/**
 * Lateral water discharge (mm / year) per 5 cm slice, from the surface to 1 m below the deepest
 * drainage base (PLEASE, Schoumans et al. 2013).
 *
 * - The year is sampled at the groundwater levels of the duration line (0.5–11.5 months, see
 *   `groundwaterDepthAtPercentile`).
 * - At each level h the drainage rate is its height above the deep system plus its height above the
 *   shallow system ÷ 0.35 (Schoumans et al. 2013, Eq. 11). The deep system is the drains when
 *   recorded, otherwise the ditches at GLG; the shallow system is trenches at GHG. A drain level
 *   above GHG swaps the two, so the deep system is always the deeper one.
 * - The water of each level spreads evenly over the depth from h to the bottom of the profile
 *   (Schoumans et al. 2013, Eq. 10), whichever system drains it.
 * - The rates are scaled so that the discharge sums to the precipitation surplus minus the wettest
 *   half month. The wettest half month (5 + 45 · e^(−0.015 · GHG) mm, at most the surplus) is spread
 *   over the slices above GHG.
 *
 * There is no seepage: all of the precipitation surplus discharges laterally. When every sampled
 * level lies below both drainage bases, only the wettest half month discharges.
 *
 * @param args.b_gwl_ghg - Mean highest groundwater level (cm below surface).
 * @param args.b_gwl_glg - Mean lowest groundwater level (cm below surface).
 * @param args.b_drain_depth - Level of the drains (cm below surface), the deep drainage base, or
 *   `null` for ditches at GLG.
 * @param args.d_psp - Precipitation surplus (mm / year); a negative surplus counts as 0.
 * @returns The bottom of the profile (cm below surface), the discharge per slice from the surface
 *   down (mm / year) and whether only the wettest half month discharges.
 */
export function calculateDischargeProfile(args: {
  b_gwl_ghg: Decimal
  b_gwl_glg: Decimal
  b_drain_depth: Decimal | null
  d_psp: Decimal
}): { z_bottom: number; flux: Decimal[]; onlyWettest: boolean } {
  return scaleDischarge(calculateDischargeShape(args), args.d_psp)
}

/**
 * The part of `calculateDischargeProfile` that does not depend on the precipitation surplus: the
 * bottom of the profile, the unscaled drainage rate per slice and the wettest half month. Computed
 * once per field, so the discharge of each year only needs `scaleDischarge`.
 */
export type DischargeShape = {
  /** Bottom of the profile (cm below surface) */
  z_bottom: number
  /** Unscaled drainage rate per slice, from the surface down */
  rate: Decimal[]
  /** Discharge in the wettest half month (mm), before it is limited to the surplus */
  wet: Decimal
  /** Number of slices above GHG, over which the wettest half month spreads */
  wetSlices: number
}

/**
 * The shape of the lateral discharge of a field (see `calculateDischargeProfile`).
 *
 * @param args - GHG, GLG and the drain level (cm below surface), as in `calculateDischargeProfile`.
 * @returns The shape, to scale with `scaleDischarge`.
 */
export function calculateDischargeShape(args: {
  b_gwl_ghg: Decimal
  b_gwl_glg: Decimal
  b_drain_depth: Decimal | null
}): DischargeShape {
  const { b_gwl_ghg: ghg, b_gwl_glg: glg } = args
  // Drains replace the ditches as the deep drainage base; trenches at GHG drain the wet periods.
  // PLEASE Eq. 11 takes hd1 as the deeper and hd2 as the shallower system, so a drain level above
  // GHG (a raised outlet of controlled drainage) becomes the shallow system, and GHG the deep one
  const base = args.b_drain_depth ?? glg
  const deep = Decimal.max(base, ghg)
  const shallow = Decimal.min(base, ghg)
  const z_bottom = Math.ceil(deep.add(PROFILE_BELOW_BASE).dividedBy(DZ).toNumber()) * DZ
  const n = z_bottom / DZ
  const rate = Array.from({ length: n }, () => new Decimal(0))

  // An integer step count, so the sampled parts of the year do not drift by rounding
  const steps = Math.floor((F_MAX - F_MIN) / F_STEP)
  for (let s = 0; s <= steps; s++) {
    const h = Decimal.max(
      groundwaterDepthAtPercentile(new Decimal(F_MIN + s * F_STEP), ghg, glg),
      0,
    )
    const r = Decimal.max(deep.sub(h), 0).add(Decimal.max(shallow.sub(h), 0).dividedBy(R_SHALLOW))
    if (r.isZero()) continue
    const perCm = r.dividedBy(new Decimal(z_bottom).sub(h))
    for (let i = 0; i < n; i++) {
      const overlap = new Decimal((i + 1) * DZ).sub(Decimal.max(i * DZ, h))
      if (overlap.gt(0)) rate[i] = rate[i].add(perCm.times(overlap))
    }
  }

  return {
    z_bottom,
    rate,
    wet: WET_BASE.add(WET_EXTRA.times(ghg.times(WET_DECLINE).negated().exp())),
    wetSlices: Math.min(n, Math.max(1, Math.ceil(ghg.dividedBy(DZ).toNumber()))),
  }
}

/**
 * The lateral discharge per slice for a precipitation surplus (see `calculateDischargeProfile`):
 * the rates scaled to the surplus minus the wettest half month, plus that half month above GHG.
 *
 * @param shape - The shape of the discharge (`calculateDischargeShape`).
 * @param d_psp - Precipitation surplus (mm / year); a negative surplus counts as 0.
 * @returns The bottom of the profile, the discharge per slice (mm / year) and whether only the
 *   wettest half month discharges.
 */
export function scaleDischarge(
  shape: DischargeShape,
  d_psp: Decimal,
): { z_bottom: number; flux: Decimal[]; onlyWettest: boolean } {
  const surplus = Decimal.max(d_psp, 0)
  const wet = Decimal.min(shape.wet, surplus)
  const sum = shape.rate.reduce((a, v) => a.add(v), new Decimal(0))
  const flux = shape.rate.map((v) => (sum.isZero() ? v : v.dividedBy(sum).times(surplus.sub(wet))))
  for (let i = 0; i < shape.wetSlices; i++) flux[i] = flux[i].add(wet.dividedBy(shape.wetSlices))
  return { z_bottom: shape.z_bottom, flux, onlyWettest: sum.isZero() }
}
