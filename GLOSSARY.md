# Farm Data Model

The shared language of FDM: the farms, fields, crops, fertilizers and soil data it records, and the norms and plans it derives from them. Each term gives the English name used in code and docs, with the Dutch label of the app in brackets.

## Language

### Farms and access

**Farm** (_Bedrijf_):
An agricultural business that manages fields and fertilizers, and for which plans and norms are calculated.
_Avoid_: business, company, holding

**Organization** (_Organisatie_):
A group of users that receives roles on farms together.

**Farm group** (_Groepen_):
A set of farms within an organization, used for grouping only; it grants no access to those farms.

**Role** (_Rol_):
The access a user or organization has to a farm: Owner (_Eigenaar_), Advisor (_Adviseur_) or Researcher (_Onderzoeker_).

**Derogation** (_Derogatie_):
Permission for a farm, for a specific year, to apply more nitrogen from animal manure than the standard norm allows.

**Organic certification** (_Bio-certificaat_):
Proof that a farm is certified organic, valid between its issue and expiry date.

**Grazing intention** (_Beweidingsintentie_):
A farm's declaration, for a given year, whether it intends to graze livestock; the norms use it. If livestock did graze that year, the intention must be yes.

**Measure** (_Maatregel_):
An agricultural practice that a farm adopts, for example to improve soil quality.

### Fields and crops

**Field** (_Perceel_):
A piece of land with a fixed boundary that a farm manages for a period.
_Avoid_: parcel, plot

**Field acquiring** (_Eigendom of pacht_):
How a field comes into use at a farm, such as ownership or a form of lease.
_Avoid_: tenure

**Crop** (_Gewas_):
A kind of crop from the catalogue, such as winter wheat or grassland.

**Cultivation** (_Teelt_, shown in the app as _Gewas_):
The growing of one crop on one field, from sowing or planting until it ends.
_Avoid_: land use, crop (for one occurrence)

**Main crop** (_Hoofdteelt_):
The cultivation that is on a field for the longest time between 15 May and 15 July of a year; it determines the norms of that field for the year.

**Catch crop** (_Vanggewas_, together with green manures shown as _Vanggewas/groenbemester_):
A cultivation sown after the main crop to take up the nitrogen left in the soil, from the statutory list of catch crops or the catch crop category of the catalogue. On sand and loess, a late or missing catch crop reduces the nitrogen norm of the next year.

**Crop residues** (_Gewasresten_):
The remains of a cultivation that are left on the field after it ends.

**Crop rotation** (_Bouwplan_; on a single field over the years shown as _Rotatie_):
The overview of which crops a farm grows on which fields. Over the years, it is also the order in which main crops follow each other on a field, such as potato, wheat, beet, after which the order repeats.

**Catalogue**:
A standard reference list of crops, fertilizers or measures with their properties, that farms choose from.

**Drainage** (_Drainage_):
The system of drains of a field, or the recorded fact that it has none. A field has one drainage at any date.

**Controlled drainage** (_Peilgestuurde drainage_):
Drainage whose outlet level can be set in a control well; each level setting (_Peil_) holds until the next one.

**Subpolder** (_Onderbemaling_):
An area where a pump keeps the water level below that of its surroundings; recorded per field as statuses over time.
_Avoid_: polder (for the status of one field)

### Harvests

**Harvest** (_Oogst_):
The event of harvesting a cultivation on a date; a cultivation can have several harvests.

**Cut** (_Snede_):
A harvest of grassland by mowing (_Maaien_).

**Harvestable** (no app label):
What a harvest yields: the produce on which yield and nutrient content are measured.

### Fertilizers

**Fertilizer** (_Meststof_):
A fertilizer product that a farm uses, either taken from the catalogue or defined by the farm itself.

**Fertilizer application** (_Bemesting_):
One application of a fertilizer to a field on a date, with a quantity and an application method.
_Avoid_: fertilizing, dressing, manuring

**Application method** (_Toedieningsmethode_):
How a fertilizer is applied to a field, such as broadcasting or injection.

**Working coefficient** (_N-werking_):
The share of the nitrogen in a fertilizer that becomes available to the crop.

### Soil

**Soil sampling** (_Bemonstering_):
Taking soil from a field at a date, depth and zone.

**Soil analysis** (_Bodemanalyse_):
The measured soil properties from a soil sampling.
_Avoid_: soil sample

**Current soil data**:
The value of each soil parameter of a field, derived from its soil analyses, that calculations use as input.

**Sampling zone**:
The part of a field that a soil sampling represents; without a zone, it represents the whole field.

**Soil condition score** (_BodemConditieScore_):
A visual assessment of a field's soil that scores indicators such as soil structure.

**BLN soil quality** (_BLN-bodemkwaliteit_):
A soil quality assessment of a field with the BLN indicator system, calculated from soil and field data; a soil condition score can be one of its inputs.

### Norms and plans

**Norm** (_Gebruiksnorm_; the space it leaves is shown as _Gebruiksruimte_ or _Ruimte_):
The legal maximum of a nutrient that may be applied on a field or farm in a year.
_Avoid_: usage space, quota, limit

**Norm filling** (_Opvulling_):
How much of a norm the fertilizer applications use.

**Fertilizer plan** (_Bemestingsplan_):
A farm's plan of fertilizer applications for a year. Also the name of the report type that sets out this plan with its norms and advice.

### Reports

**Report** (_Rapport_):
An immutable snapshot of a farm for one year and one report type, as it was on the day it was generated. It is stored with the input it was calculated from and its content, and is available as PDF and JSON. Fertilizer plans made before reports existed have no stored input or content and are available as PDF only. It turns _Verouderd_ when the farm's data changes; it is never updated.
_Avoid_: export, document, plan (for the report itself)

**Report type** (_Soort rapport_):
The definition of what a report contains, how its input is collected and how its content is calculated and rendered, such as the fertilizer plan.

**Block**:
A named part of a report type's content with a plain-language description and its own schema, such as the norms or the fields of a fertilizer plan.

**Share** (_Delen_):
One organization holds one report of a farm, as it is. The organization gets no role on the farm and sees no later changes. A farm shares a report only by submitting it for a data request of the organization (see **Submit**), so an organization only holds reports it asked for. A share ends when the owner withdraws it (_Intrekken_), submits a newer report of the same type and year in its place, or the end date of access passes; the organization keeps an entry without content.
_Avoid_: access to a report (_toegang_ is only used for roles)

**Recipient**:
An organization a report is shared with. Its members may read that report and nothing else of the farm.

**Data request** (_Uitvraag_):
An organization asks farms for a report: which report type, which years, for what purpose, until when, and optionally which farms (the target group). Only a verified organization places one, and it has one open request per report type and year. After approval only its title and whether it is reached only by link change; to ask something else, the organization ends it (_Beëindigen_) and places a new one.
_Avoid_: survey, campaign

**Approval** (_Goedkeuring_):
The platform operator checks a data request before farms see it, and approves or rejects it with a reason (_Afgewezen_). A rejected request can be changed and placed again. Placing, approving, rejecting and ending are recorded as events; the status of a request follows from them.

**Target group** (_Doelgroep_):
The farms a data request is meant for, by region, cultivation, animal species or KvK number. A farm that does not fit never sees the request. The KvK check uses the KvK number the farm entered itself.

**Matching fields** (_Passende percelen_):
The fields of a farm that meet the region and crop criteria of a data request in a year. A request can ask for a report of only these fields; the farm totals in it stay those of the whole farm.

**Participation** (_Deelname_):
A farm takes part in a data request: its owner accepted it. Either side can end it, and it ends with the request; reports already submitted stay shared until they are withdrawn or the end date of access passes.

**Submit** (_Indienen_):
The farm owner shares a report for a data request it takes part in. A later submission of the same year replaces the earlier one (_Opnieuw indienen_).

**Season plan** (_Plan volgend seizoen_):
The fields, main crops, catch crops, measures, fertilizer applications and expected harvests of a farm for a coming year, proposed from earlier years and recorded as ordinary records. There is no separate draft.

### Calculated results

**Nitrogen balance** (_Stikstofbalans_):
The nitrogen supplied to and removed from a field or farm over a year, and the difference between them.

**Organic matter balance** (_Organische-stofbalans_):
The organic matter supplied to a field compared with what breaks down.

**Nutrient advice** (_Bemestingsadvies_):
The recommended doses of nutrients for a cultivation on a field, based on the crop and the current soil data; it names nutrients, not fertilizers.
_Avoid_: fertilizer advice
