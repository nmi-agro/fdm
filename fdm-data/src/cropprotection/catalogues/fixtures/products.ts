/**
 * The real products used as test data, with the reason each one is in the list. The files next to
 * this one are made from it by `update-ctgb.ts --fixtures`.
 */

/** Day the test data was downloaded. Tests use it as "today", so they don't depend on the clock. */
export const fixturesDate = "2026-12-24"

/** A product in the test data. */
export interface FixtureProduct {
  /** Ctgb id */
  id: string
  /** Name of the file, without `.json` */
  file: string
  /** What the product tests */
  reason: string
  /** Names of the uses to keep; all uses when left out */
  uses?: string[]
}

export const fixtureProducts: FixtureProduct[] = [
  {
    id: "14709",
    file: "dagonis",
    reason: "normal product, with uses in the open field and indoors",
    uses: ["WG 01", "WG 02a", "WG 03", "WG 08a", "WG 08b"],
  },
  {
    id: "12760",
    file: "luna-sensation",
    reason: "authorisation ended, stocks may still be used",
    uses: ["# 06", "# 07"],
  },
  { id: "14078", file: "fontelis", reason: "expired less than 18 months ago" },
  { id: "25105", file: "thiovit-jet-expired", reason: "expired years ago" },
  {
    id: "139",
    file: "thiovit-jet",
    reason: "has professional and non-professional uses",
    uses: ["# WG 01", "# WG 07a", "# WG np 01a"],
  },
  {
    id: "14848",
    file: "rosan",
    reason: "authorised, no current label, old end of use",
    uses: ["WG01"],
  },
  { id: "25775", file: "tachigaren-ls", reason: "no label at all" },
  { id: "25324", file: "zampro-plus", reason: "current label without a PDF" },
  { id: "11297", file: "ranman-top", reason: "two current labels", uses: ["# WG 01a"] },
  {
    id: "25022",
    file: "natuurazijn",
    reason: "basic substance: no number, no end date; also used against weeds",
    uses: ["WG01", "WG02", "WG06"],
  },
  { id: "25018", file: "sucrose", reason: "maximum dose of 0" },
  { id: "30986", file: "movento-exemption", reason: "temporary exemption without a number" },
  { id: "15995", file: "dpx-qgu42", reason: "different numbers per crop cycle and per 12 months" },
  {
    id: "1188",
    file: "captosan-500-sc",
    reason: "months over New Year",
    uses: ["# WG 05b, 7b, 9b"],
  },
  {
    id: "23960",
    file: "surround",
    reason: "growth stages over the winter",
    uses: ["WG-01"],
  },
  { id: "26145", file: "homerun", reason: "use without a crop", uses: ["WG 02", "WG 12"] },
  {
    id: "176",
    file: "pirimor",
    reason: "lowest water volume above the highest",
    uses: ["WG05-06-07-08"],
  },
  {
    id: "14972",
    file: "dutchtrig",
    reason: "content is not a number; substance without CAS number",
  },
  { id: "15538", file: "daiko", reason: "contains a safener, which is not an active substance" },
  {
    id: "12747",
    file: "fox-480-sc",
    reason: "the same use twice",
    uses: ["WG01a"],
  },
  {
    id: "16449",
    file: "roundup-dynamic",
    reason: "same name for different uses",
    uses: ["WG06"],
  },
  {
    id: "11674",
    file: "scelta",
    reason: "two restrictions in one Ctgb item, with different locations and periods",
    uses: ["# WG 03", "20151297-1"],
  },
  { id: "11810", file: "peak", reason: "groundwater condition over several years", uses: ["WG01"] },
  {
    id: "9631",
    file: "kerb-flo",
    reason: "three restrictions on one use, different per location",
    uses: ["WG 07"],
  },
  { id: "30923", file: "segador", reason: "restriction about surface water", uses: ["WG01"] },
  {
    id: "11310",
    file: "raptol",
    reason: "organic: both substances are allowed",
    uses: ["WG 09c", "WG 02b, 04b, 06b"],
  },
  { id: "30070", file: "vitorna", reason: "organic: one of two substances is allowed" },
  {
    id: "15546",
    file: "beloukha",
    reason: "organic: substance is not allowed as herbicide",
    uses: ["WG 01a", "WG 01b"],
  },
  { id: "30740", file: "sankari", reason: "organic: same substance as insecticide, not clear" },
  { id: "12196", file: "regulex-10sg", reason: "organic: gibberellins, not clear" },
  {
    id: "14288",
    file: "decis-protech",
    reason: "substance with a maximum for all products together",
    uses: ["WG 03"],
  },
  { id: "16361", file: "clonex", reason: "left out: non-professional" },
  { id: "16993", file: "freshline-fruteen", reason: "left out: indoor use only" },
]
