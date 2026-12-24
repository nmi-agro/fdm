import Decimal from "decimal.js"

/** Thickness of a slice of the PLEASE profile (cm). */
export const DZ = 5

/**
 * Bottom of PLEASE layer 1, the tilled topsoil (cm below surface; Schoumans et al. 2013). The P
 * profile and the water discharge use the same layers, so the water of a layer carries the P of
 * that layer.
 */
export const LAYER_1 = 20
/** Bottom of PLEASE layer 2 (cm below surface; Schoumans et al. 2013). */
export const LAYER_2 = 50

/** Depth of the profile below GLG, the ditches (cm): no lateral flow deeper (PLEASE). */
const PROFILE_BELOW_BASE = 100

/**
 * Drainage resistance of the shallow system (trenches) relative to the deep system (ditches):
 * r2 / r1 = 1.4 · L2 / L1 = 1.4 · 0.25. Both resistances are proportional to the spacing
 * (r1 = γ · L1, r2 = 1.4 · γ · L2; Ernst 1978, ratio 1.2–1.6), and the trench spacing is taken as 25 %
 * of the ditch spacing (Schoumans et al. 2013, Eq. 12 and the application to the Schuitenbeek). A
 * ratio of 1.2–1.6 changes the load by 0 % (Schoumans et al. 2013, Table 2).
 */
const R_SHALLOW = new Decimal(0.35)

/**
 * Duration (months) over which the duration line is sampled: 0.5–11.5 months, its valid range
 * (Schoumans et al. 2013, Eq. 13). The wettest half month is the separate term `WET_*` (Eq. 14);
 * in the driest half month the lateral flux is negligible (Schoumans et al. 2013, p. 142).
 */
const D_MIN = 0.5
const D_MAX = 11.5
/** Sampling step of the duration line (months; 0.06 months is 0.5 % of the year). Implementation. */
const D_STEP = 0.06

/**
 * Discharge in the wettest half month (mm): 5 + 45 · e^(−0.015 · GHG) (Schoumans et al. 2013,
 * Eq. 14; 30 mm at a GHG of 40 cm, for flat land). PLEASE gives the amount, not the depth: in very
 * wet periods "overland flow and high lateral water fluxes through P enriched layers" occur
 * (Schoumans et al. 2013). Assumption: this water flows through the topsoil, layer 1 (0–20 cm).
 */
const WET_BASE = new Decimal(5)
const WET_EXTRA = new Decimal(45)
const WET_DECLINE = new Decimal(0.015)

/**
 * Groundwater depth (cm below surface) that the groundwater stands above (shallower) during D months
 * of the year: the duration line of van der Sluijs (1982), as given by Schoumans et al. (2013, Eq. 13):
 *
 * h = β0 + β1 · GHG + β2 · GLG
 * β0 = 8.9 + 1.025 D − 1.189 D² + 0.08882 D³
 * β1 = 0.97 + 0.01333 D − 0.01583 D² + 0.00059 D³
 * β2 = −0.23 + 0.1228 D
 *
 * Valid for D from 0.5 to 11.5 months. Small D gives a depth near GHG, large D a depth near GLG.
 *
 * @param d - Duration D (months).
 * @param ghg - Mean highest groundwater level (cm below surface).
 * @param glg - Mean lowest groundwater level (cm below surface).
 * @returns The groundwater depth (cm below surface).
 */
export function groundwaterDepthAtDuration(d: Decimal, ghg: Decimal, glg: Decimal): Decimal {
  const b0 = new Decimal(8.9)
    .add(d.times(1.025))
    .sub(d.pow(2).times(1.189))
    .add(d.pow(3).times(0.08882))
  const b1 = new Decimal(0.97)
    .add(d.times(0.01333))
    .sub(d.pow(2).times(0.01583))
    .add(d.pow(3).times(0.00059))
  const b2 = new Decimal(-0.23).add(d.times(0.1228))
  return b0.add(b1.times(ghg)).add(b2.times(glg))
}

/**
 * The part of the lateral discharge of a field that does not depend on the precipitation surplus
 * (see `calculateDischargeShape`). Computed once per field, so the discharge of each year only
 * needs `scaleDischarge`.
 */
export type DischargeShape = {
  /** Bottom of the profile (cm below surface) */
  z_bottom: number
  /** Unscaled drainage rate per slice, from the surface down */
  rate: Decimal[]
  /** Discharge in the wettest half month (mm), before it is limited to the surplus */
  wet: Decimal
  /** Number of slices of the topsoil (0–20 cm), over which the wettest half month spreads */
  wetSlices: number
}

/**
 * The shape of the lateral water discharge of a field, per 5 cm slice from the surface to 1 m below
 * GLG (PLEASE, Schoumans et al. 2013). Scale it to the precipitation surplus of a year with
 * `scaleDischarge`.
 *
 * Drainage flux at a groundwater level h (Schoumans et al. 2013, Eq. 11 and 12):
 *
 * q_dr(h) = max(0, h_d1 − h) / r_1 + max(0, h_d2 − h) / r_2,   r_2 / r_1 = 1.4 · L_2 / L_1
 *
 * - h_d1, h_d2: depth of the ditches and of the trenches (cm below surface)
 * - r_1, r_2: their drainage resistances (d); L_1, L_2: their spacing (m)
 *
 * Lateral flux at depth z (Eq. 10), summed over the levels h of the year:
 *
 * J(z) = Σ_h q_dr(h) / (z_L − h) · D(h),   for h ≤ z < z_L
 *
 * - z_L: bottom of the profile, 1 m below the deepest drainage level (cm below surface)
 * - D(h): the part of the year the groundwater stands at h (Eq. 13)
 *
 * Choices for FDM:
 * - The year is sampled at the levels of the duration line, every 0.06 months (0.5 % of the year)
 *   from 0.5 to 11.5 months (`groundwaterDepthAtDuration`), each with the same weight.
 * - Without measured ditch and trench depths, GLG and GHG stand in for them (an assumption,
 *   as in the Schuitenbeek application of Schoumans et al. 2013), so z_L = GLG + 1 m.
 * - r_1 is set to 1. PLEASE fits a common factor γ (r_1 = γ · L_1) so that the flux sums to the
 *   annual discharge (Eq. 9); `scaleDischarge` does the same by scaling the rates.
 * - `scaleDischarge` scales the rates so that the discharge sums to the precipitation surplus minus
 *   the wettest half month, J_0.5 = 5 + 45 · e^(−0.015 · GHG) mm, at most the surplus (Eq. 14).
 *   Assumption: that half month flows through the topsoil (0–20 cm, `LAYER_1`), the P-rich layer;
 *   PLEASE gives its amount, not its depth.
 *
 * The amount of water is the precipitation surplus; the groundwater levels only set its depth.
 * Tile drains are not used: PLEASE needs their place among the ditches and trenches, which FDM
 * does not record, and on the test fields a drain depth changed the leaching by at most 2 %. There
 * is no seepage: all of the precipitation surplus discharges laterally. When every sampled level
 * lies below GLG, only the wettest half month discharges.
 *
 * @param args.b_gwl_ghg - Mean highest groundwater level (cm below surface).
 * @param args.b_gwl_glg - Mean lowest groundwater level (cm below surface).
 * @returns The shape, to scale with `scaleDischarge`.
 */
export function calculateDischargeShape(args: {
  b_gwl_ghg: Decimal
  b_gwl_glg: Decimal
}): DischargeShape {
  const { b_gwl_ghg: ghg, b_gwl_glg: glg } = args
  const z_bottom = Math.ceil(glg.add(PROFILE_BELOW_BASE).dividedBy(DZ).toNumber()) * DZ
  const n = z_bottom / DZ
  const rate = Array.from({ length: n }, () => new Decimal(0))

  // An integer step count, so the sampled parts of the year do not drift by rounding
  const steps = Math.floor((D_MAX - D_MIN) / D_STEP)
  for (let s = 0; s <= steps; s++) {
    const h = Decimal.max(groundwaterDepthAtDuration(new Decimal(D_MIN + s * D_STEP), ghg, glg), 0)
    const r = Decimal.max(glg.sub(h), 0).add(Decimal.max(ghg.sub(h), 0).dividedBy(R_SHALLOW))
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
    wetSlices: Math.min(n, LAYER_1 / DZ),
  }
}

/**
 * The lateral discharge per slice for a precipitation surplus (see `calculateDischargeShape`):
 * the rates scaled to the surplus minus the wettest half month, plus that half month in the topsoil.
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
