import { parseCattleEartag } from "@nmi-agro/fdm-data"
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm"
import type {
  Animal,
  AnimalAssignmentHistory,
  AnimalAssignmentOfFarm,
  AnimalCategoryCatalogue,
  HerdCensus,
} from "./animal.types"
import type { PrincipalId } from "./authorization.types"
import type { FdmType } from "./fdm.types"
import {
  type AnimalCategory,
  type AnimalSex,
  assertAnimalCategoryMove,
  assertAnimalMatchesCategory,
  getAnimalCategory,
  getAnimalSexForCategory,
  getHerdCategory,
} from "./animal-category"
import { assertCoatColorMatchesSpecies } from "./animal-coat-color"
import { checkPermission } from "./authorization"
import { getEnabledAnimalCategoryCatalogues } from "./catalogues"
import * as schema from "./db/schema"
import { handleError } from "./error"
import { lockFarm, lockFarmOf } from "./farm-scope"
import { assertHerdRunsOn, assertNoGrazingFrom, insertHerd } from "./herd"
import { createId } from "./id"
import { overlapsHalfOpen } from "./interval"

/**
 * Retrieves animal categories from the catalogues selected for a farm.
 */
export async function getAnimalCategoriesForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
): Promise<AnimalCategoryCatalogue[]> {
  try {
    const sources = await getEnabledAnimalCategoryCatalogues(fdm, principal_id, b_id_farm)
    return await getAnimalCategoriesFromCatalogues(fdm, sources)
  } catch (err) {
    throw handleError(err, "Exception for getAnimalCategoriesForFarm", {
      principal_id,
      b_id_farm,
    })
  }
}

/**
 * Retrieves animal categories from the specified catalogue sources.
 *
 * No permission check is performed because catalogue rows are shared reference data.
 */
export async function getAnimalCategoriesFromCatalogues(
  fdm: FdmType,
  sources: schema.animalCategoryCatalogueSelectingTypeSelect["l_category_source"][],
): Promise<AnimalCategoryCatalogue[]> {
  try {
    if (sources.length === 0) {
      return []
    }

    return await fdm
      .select()
      .from(schema.animalCategoriesCatalogue)
      .where(inArray(schema.animalCategoriesCatalogue.l_category_source, sources))
      .orderBy(
        asc(schema.animalCategoriesCatalogue.l_category_source),
        asc(schema.animalCategoriesCatalogue.l_category),
      )
  } catch (err) {
    throw handleError(err, "Exception for getAnimalCategoriesFromCatalogues", { sources })
  }
}

/**
 * SQL condition: the herd assignment runs on `date`, so it started on or before that date and has
 * not ended by then. An animal with a departure in the future is still in its herd until that date.
 */
function activeAssignmentOn(date: Date): SQL {
  return and(
    lte(schema.animalAssigning.l_assigning_start, date),
    or(
      isNull(schema.animalAssigning.l_assigning_end),
      gt(schema.animalAssigning.l_assigning_end, date),
    ),
  ) as SQL
}

/**
 * SQL value for the moment a row is actually written. A column default (`now()`) is the start of
 * the transaction; two moves that wait for the farm lock can start in one order and write in the
 * other, so moves record this instead and `created` follows the order in which they happened.
 */
function writtenAt(): SQL<Date> {
  return sql<Date>`clock_timestamp()`
}

/**
 * SQL condition: the animal has no departure, or departs after `date`. It does not check the
 * arrival; combine it with an arrival or assignment condition where that matters.
 */
function notDepartedBy(date: Date): SQL {
  return or(
    isNull(schema.animalLeaving.l_leaving_date),
    gt(schema.animalLeaving.l_leaving_date, date),
  ) as SQL
}

/**
 * Adds a single individual animal asset to a farm and assigns it to an active herd.
 * For animals born on the farm,
 * l_birth_date and l_arriving_date must be equal.
 *
 * The life number (`l_id_eartag`) of cattle is checked with `parseCattleEartag` from
 * `@nmi-agro/fdm-data`: a Dutch life number must have a valid format and check digit and is stored
 * as `NL` followed by its digits; a foreign one is stored as entered. Without an explicit
 * `l_id_worknumber`, the work number is taken from a Dutch life number, or otherwise assigned
 * automatically from 10001 upwards. Work number and life number must not be in use by another
 * animal that is still on the farm. The life number of the mother (`l_id_eartag_mother`) is
 * checked and normalized the same way, but may be in use: the mother is often on the farm too.
 *
 * An animal of unknown sex added to a herd whose category allows one sex only gets that sex.
 *
 * @param fdm - The FDM instance providing connection to the database.
 * @param principal_id - Identifier of the principal adding the animal.
 * @param b_id_farm - Identifier of the farm.
 * @param l_id_herd - Identifier of the herd to assign the animal to.
 * @param properties - Optional details for the animal.
 * @returns Unique identifier of the new animal.
 */
export async function addAnimal(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  properties?: {
    l_id_eartag?: schema.animalsTypeInsert["l_id_eartag"]
    l_id_worknumber?: schema.animalsTypeInsert["l_id_worknumber"]
    l_specie?: schema.animalsTypeInsert["l_specie"]
    l_breed?: schema.animalsTypeInsert["l_breed"]
    l_coatcolor?: schema.animalsTypeInsert["l_coatcolor"]
    l_birth_date?: schema.animalsTypeInsert["l_birth_date"]
    l_sex?: schema.animalsTypeInsert["l_sex"]
    l_id_eartag_mother?: schema.animalsTypeInsert["l_id_eartag_mother"]
    l_arriving_method?: schema.animalArrivingTypeInsert["l_arriving_method"]
    l_arriving_date?: schema.animalArrivingTypeInsert["l_arriving_date"]
    l_leaving_date?: schema.animalLeavingTypeInsert["l_leaving_date"]
    l_leaving_method?: schema.animalLeavingTypeInsert["l_leaving_method"]
  },
): Promise<schema.animalsTypeSelect["l_id_animal"]> {
  try {
    await checkPermission(fdm, "farm", "write", b_id_farm, principal_id, "addAnimal")

    return await fdm.transaction(async (tx) => {
      // Take the farm lock before reading the herd category, so a concurrent category change of
      // the herd (updateHerd takes the same lock) cannot slip in between
      await lockFarm(tx, b_id_farm)

      const arrivingMethod = properties?.l_arriving_method ?? "born"
      let birthdate = properties?.l_birth_date ?? null
      let arrivingDate = properties?.l_arriving_date ?? birthdate ?? new Date()
      if (arrivingMethod === "born") {
        if (birthdate && properties?.l_arriving_date) {
          if (new Date(birthdate).getTime() !== new Date(properties.l_arriving_date).getTime()) {
            throw new Error(
              "l_birth_date and l_arriving_date must be equal when l_arriving_method is 'born'",
            )
          }
        }
        if (!birthdate) {
          birthdate = arrivingDate
        } else {
          arrivingDate = birthdate
        }
      }
      // An animal cannot leave before it arrived; leaving at its arrival is an empty stay
      if (properties?.l_leaving_date) {
        assertNotBefore(
          properties.l_leaving_date,
          arrivingDate,
          "Departure cannot be before the arrival",
        )
      }

      // The animal joins the herd on its arrival date, so the herd must run on that date, and it
      // stays until its departure, which may not come after the end of the herd
      const herdFarm = await assertHerdRunsOn(
        tx,
        l_id_herd,
        arrivingDate,
        properties?.l_leaving_date ?? null,
      )
      if (herdFarm !== b_id_farm) {
        throw new Error(`Herd ${l_id_herd} does not belong to farm ${b_id_farm}`)
      }

      const category = await getHerdCategory(tx, l_id_herd)
      const l_specie = properties?.l_specie ?? category.l_specie
      assertAnimalMatchesCategory(category, l_specie, properties?.l_sex ?? null)
      if (properties?.l_coatcolor) {
        assertCoatColorMatchesSpecies(properties.l_coatcolor, l_specie)
      }
      // An animal of unknown sex in a category for one sex has that sex
      const l_sex = getAnimalSexForCategory(category, properties?.l_sex ?? null)

      const l_id_animal = createId()
      const eartag = properties?.l_id_eartag
        ? normalizeEartag(properties.l_id_eartag, l_specie)
        : null
      let l_id_worknumber = properties?.l_id_worknumber ?? eartag?.worknumber
      if (l_id_worknumber === undefined || l_id_worknumber === null) {
        const next = await getNextWorknumber(tx, b_id_farm)
        assertWorknumberRange(next, 1)
        l_id_worknumber = String(next)
      }

      // Departed animals don't block a number, so an animal recorded as already gone isn't checked
      const isPresent =
        !properties?.l_leaving_date || new Date(properties.l_leaving_date) > new Date()
      if (isPresent) {
        await assertIdentifierAvailable(tx, b_id_farm, "l_id_worknumber", l_id_worknumber)
        if (eartag?.l_id_eartag) {
          await assertIdentifierAvailable(tx, b_id_farm, "l_id_eartag", eartag.l_id_eartag)
        }
      }

      await tx.insert(schema.animals).values({
        l_id_animal,
        l_id_eartag: eartag?.l_id_eartag ?? null,
        l_id_worknumber,
        l_specie,
        l_breed: properties?.l_breed ?? null,
        l_coatcolor: properties?.l_coatcolor ?? null,
        l_birth_date: birthdate,
        l_sex,
        l_id_eartag_mother: properties?.l_id_eartag_mother
          ? normalizeEartag(properties.l_id_eartag_mother, l_specie).l_id_eartag
          : null,
      })

      await tx.insert(schema.animalArriving).values({
        l_id_animal,
        b_id_farm,
        l_arriving_date: arrivingDate,
        l_arriving_method: arrivingMethod,
      })

      // An animal stays in its herd until it leaves the farm
      await tx.insert(schema.animalAssigning).values({
        l_id_animal,
        l_id_herd,
        l_assigning_start: arrivingDate,
        l_assigning_end: properties?.l_leaving_date ?? null,
      })

      if (properties?.l_leaving_date) {
        await tx.insert(schema.animalLeaving).values({
          l_id_animal,
          l_leaving_date: properties.l_leaving_date,
          l_leaving_method: properties.l_leaving_method ?? null,
        })
      }

      return l_id_animal
    })
  } catch (err) {
    throw handleError(err, "Exception for addAnimal", { b_id_farm, l_id_herd, properties })
  }
}

/**
 * Retrieves details for a specific animal.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal requesting animal details.
 * @param l_id_animal - Animal ID.
 * @returns Animal details object.
 */
export async function getAnimal(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_animal: schema.animalsTypeSelect["l_id_animal"],
): Promise<Animal> {
  try {
    await checkPermission(fdm, "animal", "read", l_id_animal, principal_id, "getAnimal")

    // The herd the animal is in now; an animal with a departure in the future is still in it
    const now = new Date()
    const rows = await fdm
      .select({
        l_id_animal: schema.animals.l_id_animal,
        l_id_eartag: schema.animals.l_id_eartag,
        l_id_worknumber: schema.animals.l_id_worknumber,
        l_specie: schema.animals.l_specie,
        l_breed: schema.animals.l_breed,
        l_coatcolor: schema.animals.l_coatcolor,
        l_birth_date: schema.animals.l_birth_date,
        l_sex: schema.animals.l_sex,
        l_id_eartag_mother: schema.animals.l_id_eartag_mother,
        b_id_farm: schema.animalArriving.b_id_farm,
        l_arriving_method: schema.animalArriving.l_arriving_method,
        l_arriving_date: schema.animalArriving.l_arriving_date,
        l_leaving_date: schema.animalLeaving.l_leaving_date,
        l_leaving_method: schema.animalLeaving.l_leaving_method,
        l_id_herd: schema.animalAssigning.l_id_herd,
        l_id_category: schema.herds.l_id_category,
        l_category: schema.animalCategoriesCatalogue.l_category,
        l_sex_options: schema.animalCategoriesCatalogue.l_sex_options,
        created: schema.animals.created,
        updated: schema.animals.updated,
      })
      .from(schema.animals)
      .innerJoin(
        schema.animalArriving,
        eq(schema.animals.l_id_animal, schema.animalArriving.l_id_animal),
      )
      .leftJoin(
        schema.animalLeaving,
        eq(schema.animals.l_id_animal, schema.animalLeaving.l_id_animal),
      )
      .leftJoin(
        schema.animalAssigning,
        and(
          eq(schema.animals.l_id_animal, schema.animalAssigning.l_id_animal),
          activeAssignmentOn(now),
        ),
      )
      .leftJoin(schema.herds, eq(schema.animalAssigning.l_id_herd, schema.herds.l_id_herd))
      .leftJoin(
        schema.animalCategoriesCatalogue,
        eq(schema.herds.l_id_category, schema.animalCategoriesCatalogue.l_id_category),
      )
      .where(eq(schema.animals.l_id_animal, l_id_animal))
      .limit(1)

    if (rows.length === 0) {
      throw new Error("Animal does not exist")
    }

    return rows[0] as Animal
  } catch (err) {
    throw handleError(err, "Exception for getAnimal", { l_id_animal })
  }
}

/**
 * Retrieves all animals currently assigned to a herd.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal requesting animals.
 * @param l_id_herd - Herd ID.
 * @returns Array of active animals in the herd.
 */
export async function getAnimalsForHerd(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_herd: schema.herdsTypeSelect["l_id_herd"],
): Promise<Animal[]> {
  try {
    await checkPermission(fdm, "herd", "read", l_id_herd, principal_id, "getAnimalsForHerd")

    // Animals in the herd now; an animal with a departure in the future is still in it
    const now = new Date()
    const rows = await fdm
      .select({
        l_id_animal: schema.animals.l_id_animal,
        l_id_eartag: schema.animals.l_id_eartag,
        l_id_worknumber: schema.animals.l_id_worknumber,
        l_specie: schema.animals.l_specie,
        l_breed: schema.animals.l_breed,
        l_coatcolor: schema.animals.l_coatcolor,
        l_birth_date: schema.animals.l_birth_date,
        l_sex: schema.animals.l_sex,
        l_id_eartag_mother: schema.animals.l_id_eartag_mother,
        b_id_farm: schema.animalArriving.b_id_farm,
        l_arriving_method: schema.animalArriving.l_arriving_method,
        l_arriving_date: schema.animalArriving.l_arriving_date,
        l_leaving_date: schema.animalLeaving.l_leaving_date,
        l_leaving_method: schema.animalLeaving.l_leaving_method,
        l_id_herd: schema.animalAssigning.l_id_herd,
        l_id_category: schema.herds.l_id_category,
        l_category: schema.animalCategoriesCatalogue.l_category,
        l_sex_options: schema.animalCategoriesCatalogue.l_sex_options,
        created: schema.animals.created,
        updated: schema.animals.updated,
      })
      .from(schema.animals)
      .innerJoin(
        schema.animalArriving,
        eq(schema.animals.l_id_animal, schema.animalArriving.l_id_animal),
      )
      .innerJoin(
        schema.animalAssigning,
        and(
          eq(schema.animals.l_id_animal, schema.animalAssigning.l_id_animal),
          eq(schema.animalAssigning.l_id_herd, l_id_herd),
          activeAssignmentOn(now),
        ),
      )
      .innerJoin(schema.herds, eq(schema.animalAssigning.l_id_herd, schema.herds.l_id_herd))
      .leftJoin(
        schema.animalCategoriesCatalogue,
        eq(schema.herds.l_id_category, schema.animalCategoriesCatalogue.l_id_category),
      )
      .leftJoin(
        schema.animalLeaving,
        eq(schema.animals.l_id_animal, schema.animalLeaving.l_id_animal),
      )
      .where(notDepartedBy(now))
      .orderBy(desc(schema.animals.created))

    return rows as Animal[]
  } catch (err) {
    throw handleError(err, "Exception for getAnimalsForHerd", { l_id_herd })
  }
}

/**
 * Retrieves all animals belonging to a farm.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal requesting animals.
 * @param b_id_farm - Farm ID.
 * @param atDate - Optional status date. The default is the current timestamp.
 * @returns Array of animals present on the farm at the status date.
 */
export async function getAnimalsForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  atDate = new Date(),
): Promise<Animal[]> {
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "getAnimalsForFarm")

    const rows = await fdm
      .select({
        l_id_animal: schema.animals.l_id_animal,
        l_id_eartag: schema.animals.l_id_eartag,
        l_id_worknumber: schema.animals.l_id_worknumber,
        l_specie: schema.animals.l_specie,
        l_breed: schema.animals.l_breed,
        l_coatcolor: schema.animals.l_coatcolor,
        l_birth_date: schema.animals.l_birth_date,
        l_sex: schema.animals.l_sex,
        l_id_eartag_mother: schema.animals.l_id_eartag_mother,
        b_id_farm: schema.animalArriving.b_id_farm,
        l_arriving_method: schema.animalArriving.l_arriving_method,
        l_arriving_date: schema.animalArriving.l_arriving_date,
        l_leaving_date: schema.animalLeaving.l_leaving_date,
        l_leaving_method: schema.animalLeaving.l_leaving_method,
        l_id_herd: schema.animalAssigning.l_id_herd,
        l_id_category: schema.herds.l_id_category,
        l_category: schema.animalCategoriesCatalogue.l_category,
        l_sex_options: schema.animalCategoriesCatalogue.l_sex_options,
        created: schema.animals.created,
        updated: schema.animals.updated,
      })
      .from(schema.animals)
      .innerJoin(
        schema.animalArriving,
        and(
          eq(schema.animals.l_id_animal, schema.animalArriving.l_id_animal),
          eq(schema.animalArriving.b_id_farm, b_id_farm),
        ),
      )
      .leftJoin(
        schema.animalLeaving,
        eq(schema.animals.l_id_animal, schema.animalLeaving.l_id_animal),
      )
      .leftJoin(
        schema.animalAssigning,
        and(
          eq(schema.animals.l_id_animal, schema.animalAssigning.l_id_animal),
          activeAssignmentOn(atDate),
        ),
      )
      .leftJoin(schema.herds, eq(schema.animalAssigning.l_id_herd, schema.herds.l_id_herd))
      .leftJoin(
        schema.animalCategoriesCatalogue,
        eq(schema.herds.l_id_category, schema.animalCategoriesCatalogue.l_id_category),
      )
      .where(
        and(
          or(
            isNull(schema.animalArriving.l_arriving_date),
            lte(schema.animalArriving.l_arriving_date, atDate),
          ),
          notDepartedBy(atDate),
        ),
      )
      .orderBy(desc(schema.animals.created))

    return rows as Animal[]
  } catch (err) {
    throw handleError(err, "Exception for getAnimalsForFarm", { b_id_farm, atDate })
  }
}

/**
 * Retrieves the animals that were on a farm at some moment during a period, including those that
 * left during it. Unlike {@link getAnimalsForFarm}, which returns the animals present on one date.
 *
 * An animal is on the farm from its arrival up to its departure: it counts when it arrived on or
 * before the end of the period and did not leave on or before its start. Its herd (`l_id_herd` and
 * the category fields) is the last herd it was in during the period; `null` when it was in no herd
 * then.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal requesting the animals.
 * @param b_id_farm - Farm ID.
 * @param timeframe - The period, with its start and end.
 * @returns The animals, newest record first.
 */
export async function getAnimalsForFarmInPeriod(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  timeframe: { start: Date; end: Date },
): Promise<Animal[]> {
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "getAnimalsForFarmInPeriod")

    const rows = await fdm
      .select({
        l_id_animal: schema.animals.l_id_animal,
        l_id_eartag: schema.animals.l_id_eartag,
        l_id_worknumber: schema.animals.l_id_worknumber,
        l_specie: schema.animals.l_specie,
        l_breed: schema.animals.l_breed,
        l_coatcolor: schema.animals.l_coatcolor,
        l_birth_date: schema.animals.l_birth_date,
        l_sex: schema.animals.l_sex,
        l_id_eartag_mother: schema.animals.l_id_eartag_mother,
        b_id_farm: schema.animalArriving.b_id_farm,
        l_arriving_method: schema.animalArriving.l_arriving_method,
        l_arriving_date: schema.animalArriving.l_arriving_date,
        l_leaving_date: schema.animalLeaving.l_leaving_date,
        l_leaving_method: schema.animalLeaving.l_leaving_method,
        l_id_herd: schema.animalAssigning.l_id_herd,
        l_id_category: schema.herds.l_id_category,
        l_category: schema.animalCategoriesCatalogue.l_category,
        l_sex_options: schema.animalCategoriesCatalogue.l_sex_options,
        created: schema.animals.created,
        updated: schema.animals.updated,
      })
      .from(schema.animals)
      .innerJoin(
        schema.animalArriving,
        and(
          eq(schema.animals.l_id_animal, schema.animalArriving.l_id_animal),
          eq(schema.animalArriving.b_id_farm, b_id_farm),
        ),
      )
      .leftJoin(
        schema.animalLeaving,
        eq(schema.animals.l_id_animal, schema.animalLeaving.l_id_animal),
      )
      // Every assignment that overlaps the period; the last one is kept below
      .leftJoin(
        schema.animalAssigning,
        and(
          eq(schema.animals.l_id_animal, schema.animalAssigning.l_id_animal),
          lte(schema.animalAssigning.l_assigning_start, timeframe.end),
          or(
            isNull(schema.animalAssigning.l_assigning_end),
            gt(schema.animalAssigning.l_assigning_end, timeframe.start),
          ),
        ),
      )
      .leftJoin(schema.herds, eq(schema.animalAssigning.l_id_herd, schema.herds.l_id_herd))
      .leftJoin(
        schema.animalCategoriesCatalogue,
        eq(schema.herds.l_id_category, schema.animalCategoriesCatalogue.l_id_category),
      )
      .where(
        and(
          or(
            isNull(schema.animalArriving.l_arriving_date),
            lte(schema.animalArriving.l_arriving_date, timeframe.end),
          ),
          notDepartedBy(timeframe.start),
        ),
      )
      .orderBy(
        desc(schema.animals.created),
        asc(schema.animals.l_id_animal),
        desc(schema.animalAssigning.l_assigning_start),
      )

    // One row per animal: the first row of each animal has its last assignment in the period
    const seen = new Set<string>()
    return rows.filter((row) => {
      if (seen.has(row.l_id_animal)) return false
      seen.add(row.l_id_animal)
      return true
    }) as Animal[]
  } catch (err) {
    throw handleError(err, "Exception for getAnimalsForFarmInPeriod", { b_id_farm, timeframe })
  }
}

/**
 * Retrieves the complete herd-assignment history for an animal.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal requesting the history.
 * @param l_id_animal - Animal ID.
 * @returns Assignment intervals ordered newest first.
 */
export async function getAnimalAssignmentHistory(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_animal: schema.animalsTypeSelect["l_id_animal"],
): Promise<AnimalAssignmentHistory[]> {
  try {
    await checkPermission(
      fdm,
      "animal",
      "read",
      l_id_animal,
      principal_id,
      "getAnimalAssignmentHistory",
    )

    const rows = await fdm
      .select({
        l_id_herd: schema.animalAssigning.l_id_herd,
        l_herd_name: schema.herds.l_herd_name,
        l_id_category: schema.herds.l_id_category,
        l_category: schema.animalCategoriesCatalogue.l_category,
        l_specie: schema.animalCategoriesCatalogue.l_specie,
        l_sex_options: schema.animalCategoriesCatalogue.l_sex_options,
        l_assigning_start: schema.animalAssigning.l_assigning_start,
        l_assigning_end: schema.animalAssigning.l_assigning_end,
      })
      .from(schema.animalAssigning)
      .innerJoin(schema.herds, eq(schema.animalAssigning.l_id_herd, schema.herds.l_id_herd))
      .leftJoin(
        schema.animalCategoriesCatalogue,
        eq(schema.herds.l_id_category, schema.animalCategoriesCatalogue.l_id_category),
      )
      .where(eq(schema.animalAssigning.l_id_animal, l_id_animal))
      .orderBy(desc(schema.animalAssigning.l_assigning_start))

    return rows as AnimalAssignmentHistory[]
  } catch (err) {
    throw handleError(err, "Exception for getAnimalAssignmentHistory", { l_id_animal })
  }
}

/**
 * Retrieves the periods in which animals were in the herds of a farm within a timeframe, with the
 * herd's category and the animal's birth date. A calculation can weigh every animal per day from
 * this, for example to average the livestock units over a year.
 *
 * Every assignment that overlaps the timeframe is returned whole; it is not cut to the timeframe.
 * When the animal left the farm before the assignment ended, the departure is the end.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal requesting the assignments.
 * @param b_id_farm - Farm ID.
 * @param timeframe - The period, with its start and end.
 * @returns The assignments ordered by animal and start.
 */
export async function getAnimalAssignmentsForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  timeframe: { start: Date; end: Date },
): Promise<AnimalAssignmentOfFarm[]> {
  try {
    await checkPermission(
      fdm,
      "farm",
      "read",
      b_id_farm,
      principal_id,
      "getAnimalAssignmentsForFarm",
    )

    const result = await selectAnimalAssignmentsOfFarms(fdm, [b_id_farm], timeframe)
    return result.get(b_id_farm) ?? []
  } catch (err) {
    throw handleError(err, "Exception for getAnimalAssignmentsForFarm", { b_id_farm, timeframe })
  }
}

/**
 * Retrieves the periods in which animals were in the herds of several farms within a timeframe.
 *
 * This is the multi-farm form of {@link getAnimalAssignmentsForFarm}: it checks read access to all
 * farms at once and then reads the assignments of all farms in a single query. The assignments of
 * each farm are the same as `getAnimalAssignmentsForFarm` returns for that farm.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal requesting the assignments. Needs read access to every farm.
 * @param b_id_farms - Farm IDs.
 * @param timeframe - The period, with its start and end.
 * @returns A Map keyed by farm ID (`b_id_farm`), with the assignments of the farm ordered by animal
 *   and start. Every requested farm is in the map.
 * @throws {Error} If the principal lacks read access to any of the farms, or if the query fails.
 */
export async function getAnimalAssignmentsForFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farms: schema.farmsTypeSelect["b_id_farm"][],
  timeframe: { start: Date; end: Date },
): Promise<Map<string, AnimalAssignmentOfFarm[]>> {
  try {
    const farmIds = [...new Set(b_id_farms)]
    if (farmIds.length === 0) return new Map()

    await checkPermission(
      fdm,
      "farm",
      "read",
      farmIds,
      principal_id,
      "getAnimalAssignmentsForFarms",
    )

    return await selectAnimalAssignmentsOfFarms(fdm, farmIds, timeframe)
  } catch (err) {
    throw handleError(err, "Exception for getAnimalAssignmentsForFarms", { b_id_farms, timeframe })
  }
}

/**
 * Reads the herd assignments of the animals of the given farms that overlap a timeframe, without a
 * permission check. Callers check read access to each farm first.
 *
 * @returns The assignments per farm, ordered by animal and start.
 */
async function selectAnimalAssignmentsOfFarms(
  fdm: FdmType,
  b_id_farms: schema.farmsTypeSelect["b_id_farm"][],
  timeframe: { start: Date; end: Date },
): Promise<Map<string, AnimalAssignmentOfFarm[]>> {
  const rows = await fdm
    .select({
      b_id_farm: schema.herdStarting.b_id_farm,
      l_id_animal: schema.animalAssigning.l_id_animal,
      l_id_herd: schema.animalAssigning.l_id_herd,
      l_id_category: schema.herds.l_id_category,
      l_birth_date: schema.animals.l_birth_date,
      l_assigning_start: schema.animalAssigning.l_assigning_start,
      l_assigning_end: schema.animalAssigning.l_assigning_end,
      l_leaving_date: schema.animalLeaving.l_leaving_date,
    })
    .from(schema.animalAssigning)
    .innerJoin(schema.herds, eq(schema.animalAssigning.l_id_herd, schema.herds.l_id_herd))
    .innerJoin(
      schema.herdStarting,
      and(
        eq(schema.herds.l_id_herd, schema.herdStarting.l_id_herd),
        inArray(schema.herdStarting.b_id_farm, b_id_farms),
      ),
    )
    .innerJoin(schema.animals, eq(schema.animalAssigning.l_id_animal, schema.animals.l_id_animal))
    .leftJoin(
      schema.animalLeaving,
      eq(schema.animalAssigning.l_id_animal, schema.animalLeaving.l_id_animal),
    )
    .where(
      and(
        lte(schema.animalAssigning.l_assigning_start, timeframe.end),
        or(
          isNull(schema.animalAssigning.l_assigning_end),
          gt(schema.animalAssigning.l_assigning_end, timeframe.start),
        ),
        notDepartedBy(timeframe.start),
      ),
    )
    .orderBy(asc(schema.animalAssigning.l_id_animal), asc(schema.animalAssigning.l_assigning_start))

  const result = new Map<string, AnimalAssignmentOfFarm[]>(
    b_id_farms.map((b_id_farm) => [b_id_farm, []]),
  )
  for (const { b_id_farm, l_leaving_date, ...row } of rows) {
    const l_assigning_end =
      l_leaving_date && (!row.l_assigning_end || l_leaving_date < row.l_assigning_end)
        ? l_leaving_date
        : row.l_assigning_end
    // An assignment that starts after the animal left has no days on the farm
    if (l_assigning_end && l_assigning_end <= row.l_assigning_start) {
      continue
    }
    result.get(b_id_farm)?.push({ ...row, l_assigning_end })
  }
  return result
}

/**
 * Updates properties of an existing animal. Setting `l_leaving_date` and/or
 * `l_leaving_method` records that the animal left the farm (upserted into
 * `animal_leaving`) and closes its currently active herd assignment (if any)
 * with `l_assigning_end` set to `l_leaving_date`.
 *
 * A changed `l_arriving_date` moves the start of the animal's first herd assignment along, so the
 * herd must run on the new date. An animal born on the farm (`l_arriving_method` `born`) arrives on
 * its birth date, as in {@link addAnimal}: a corrected birth date moves its arrival, and an arrival
 * date that differs from its birth date is refused.
 *
 * A life number (`l_id_eartag`, and the mother's `l_id_eartag_mother`) is checked and normalized
 * as in {@link addAnimal}; an empty string or `null` removes it. The work number is not derived
 * here: pass `l_id_worknumber` to change it.
 * While the animal is on the farm, its work number and life number must not be in use by another
 * animal that is still on the farm.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal updating the animal.
 * @param l_id_animal - Animal ID.
 * @param properties - Properties to update.
 */
export async function updateAnimal(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_animal: schema.animalsTypeSelect["l_id_animal"],
  properties: {
    l_id_eartag?: schema.animalsTypeInsert["l_id_eartag"]
    l_id_worknumber?: schema.animalsTypeInsert["l_id_worknumber"]
    l_specie?: schema.animalsTypeInsert["l_specie"]
    l_breed?: schema.animalsTypeInsert["l_breed"]
    l_coatcolor?: schema.animalsTypeInsert["l_coatcolor"]
    l_birth_date?: schema.animalsTypeInsert["l_birth_date"]
    l_sex?: schema.animalsTypeInsert["l_sex"]
    l_id_eartag_mother?: schema.animalsTypeInsert["l_id_eartag_mother"]
    l_arriving_date?: schema.animalArrivingTypeInsert["l_arriving_date"]
    l_arriving_method?: schema.animalArrivingTypeInsert["l_arriving_method"]
    l_leaving_date?: schema.animalLeavingTypeInsert["l_leaving_date"]
    l_leaving_method?: schema.animalLeavingTypeInsert["l_leaving_method"]
  },
): Promise<void> {
  try {
    await checkPermission(fdm, "animal", "write", l_id_animal, principal_id, "updateAnimal")

    const { l_leaving_date, l_leaving_method } = properties
    // Only the documented columns: a key added at runtime is never written
    const animalProperties = {
      l_id_eartag: properties.l_id_eartag,
      l_id_worknumber: properties.l_id_worknumber,
      l_specie: properties.l_specie,
      l_breed: properties.l_breed,
      l_coatcolor: properties.l_coatcolor,
      l_birth_date: properties.l_birth_date,
      l_sex: properties.l_sex,
      l_id_eartag_mother: properties.l_id_eartag_mother,
    }
    const updated = new Date()
    // The departure before this change, to find the assignment it closed
    let previousLeavingDate: Date | null = null

    await fdm.transaction(async (tx) => {
      // Serialize with every other livestock change on this farm before reading anything
      await lockFarmOf(tx, { l_id_animal })

      // The coat colour belongs to the species the animal has after this change, also when only
      // the species changes
      if (properties.l_coatcolor || properties.l_specie) {
        const [current] = await tx
          .select({
            l_specie: schema.animals.l_specie,
            l_coatcolor: schema.animals.l_coatcolor,
          })
          .from(schema.animals)
          .where(eq(schema.animals.l_id_animal, l_id_animal))
          .limit(1)
        if (!current) throw new Error("Animal does not exist")
        const l_coatcolor =
          properties.l_coatcolor !== undefined ? properties.l_coatcolor : current.l_coatcolor
        if (l_coatcolor) {
          assertCoatColorMatchesSpecies(l_coatcolor, properties.l_specie ?? current.l_specie)
        }
      }

      // A changed arrival moves the start of the first herd assignment along; an animal born on
      // the farm arrives on its birth date, so a corrected birth date moves its arrival too
      if (
        properties.l_birth_date ||
        properties.l_arriving_date ||
        properties.l_arriving_method !== undefined
      ) {
        // The departure of this same call counts, so the grouping of the dates does not matter
        const birthDate = await updateArrival(tx, l_id_animal, properties, l_leaving_date)
        if (birthDate) animalProperties.l_birth_date = birthDate
      }

      if (properties.l_specie !== undefined || properties.l_sex !== undefined) {
        const assignments = await tx
          .select({
            l_id_herd: schema.animalAssigning.l_id_herd,
          })
          .from(schema.animalAssigning)
          .where(eq(schema.animalAssigning.l_id_animal, l_id_animal))

        const current = await tx
          .select({
            l_specie: schema.animals.l_specie,
            l_sex: schema.animals.l_sex,
          })
          .from(schema.animals)
          .where(eq(schema.animals.l_id_animal, l_id_animal))
          .limit(1)

        if (current.length === 0) {
          throw new Error("Animal does not exist")
        }

        const targetSpecie = properties.l_specie ?? current[0].l_specie
        const targetSex = properties.l_sex === undefined ? current[0].l_sex : properties.l_sex

        for (const assign of assignments) {
          const category = await getHerdCategory(tx, assign.l_id_herd)
          assertAnimalMatchesCategory(category, targetSpecie, targetSex)
        }
      }

      if (properties.l_id_eartag_mother) {
        const [animal] = await tx
          .select({ l_specie: schema.animals.l_specie })
          .from(schema.animals)
          .where(eq(schema.animals.l_id_animal, l_id_animal))
          .limit(1)
        if (!animal) {
          throw new Error("Animal does not exist")
        }
        animalProperties.l_id_eartag_mother = normalizeEartag(
          properties.l_id_eartag_mother,
          properties.l_specie ?? animal.l_specie,
        ).l_id_eartag
      } else if (properties.l_id_eartag_mother !== undefined) {
        // An empty life number clears it
        animalProperties.l_id_eartag_mother = null
      }

      const identifiersChange =
        properties.l_id_eartag !== undefined || properties.l_id_worknumber !== undefined
      const leavingDateChanges = l_leaving_date !== undefined

      if (identifiersChange || leavingDateChanges) {
        const current = await tx
          .select({
            l_specie: schema.animals.l_specie,
            l_id_eartag: schema.animals.l_id_eartag,
            l_id_worknumber: schema.animals.l_id_worknumber,
            b_id_farm: schema.animalArriving.b_id_farm,
            l_arriving_date: schema.animalArriving.l_arriving_date,
            l_leaving_date: schema.animalLeaving.l_leaving_date,
          })
          .from(schema.animals)
          .innerJoin(
            schema.animalArriving,
            eq(schema.animals.l_id_animal, schema.animalArriving.l_id_animal),
          )
          .leftJoin(
            schema.animalLeaving,
            eq(schema.animals.l_id_animal, schema.animalLeaving.l_id_animal),
          )
          .where(eq(schema.animals.l_id_animal, l_id_animal))
          .limit(1)

        if (current.length === 0) {
          throw new Error("Animal does not exist")
        }

        const { b_id_farm } = current[0]
        // An animal cannot leave before it arrived; leaving at its arrival is an empty stay
        if (l_leaving_date && current[0].l_arriving_date) {
          assertNotBefore(
            l_leaving_date,
            current[0].l_arriving_date,
            "Departure cannot be before the arrival",
          )
        }
        previousLeavingDate = current[0].l_leaving_date
        if (properties.l_id_eartag !== undefined) {
          // An empty or null life number clears it
          animalProperties.l_id_eartag = properties.l_id_eartag
            ? normalizeEartag(properties.l_id_eartag, properties.l_specie ?? current[0].l_specie)
                .l_id_eartag
            : null
        }

        const leavingDate = leavingDateChanges ? l_leaving_date : current[0].l_leaving_date
        const isPresent = !leavingDate || new Date(leavingDate) > new Date()
        // Check the numbers that the animal will have, also when a corrected departure makes it
        // present again with its stored numbers
        if (isPresent) {
          const worknumber =
            properties.l_id_worknumber !== undefined
              ? properties.l_id_worknumber
              : current[0].l_id_worknumber
          const eartag =
            properties.l_id_eartag !== undefined
              ? animalProperties.l_id_eartag
              : current[0].l_id_eartag
          if (worknumber) {
            await assertIdentifierAvailable(
              tx,
              b_id_farm,
              "l_id_worknumber",
              worknumber,
              l_id_animal,
            )
          }
          if (eartag) {
            await assertIdentifierAvailable(tx, b_id_farm, "l_id_eartag", eartag, l_id_animal)
          }
        }
      }

      // The departure ends the animal's last herd assignment, so it cannot come before a move
      // that is already recorded for a later date
      if (l_leaving_date) {
        await assertNoMoveAfter(tx, [l_id_animal], l_leaving_date)
      }

      await tx
        .update(schema.animals)
        .set({ ...animalProperties, updated })
        .where(eq(schema.animals.l_id_animal, l_id_animal))

      if (l_leaving_date !== undefined || l_leaving_method !== undefined) {
        await tx
          .insert(schema.animalLeaving)
          .values({
            l_id_animal,
            l_leaving_date: l_leaving_date ?? null,
            l_leaving_method: l_leaving_method ?? null,
          })
          .onConflictDoUpdate({
            target: schema.animalLeaving.l_id_animal,
            set: { l_leaving_date, l_leaving_method, updated },
          })

        // The herd assignment ends when the animal leaves. Setting, moving or clearing the
        // departure sets, moves or clears the end of the animal's last assignment, identified by
        // its key, so an earlier assignment that ends on the same date is left alone. The last
        // assignment is the one the previous departure closed, or else the open one; an
        // assignment emptied by a correction does not count.
        if (leavingDateChanges) {
          const [last] = await tx
            .select({
              l_id_herd: schema.animalAssigning.l_id_herd,
              l_assigning_start: schema.animalAssigning.l_assigning_start,
            })
            .from(schema.animalAssigning)
            .where(
              and(
                eq(schema.animalAssigning.l_id_animal, l_id_animal),
                previousLeavingDate
                  ? eq(schema.animalAssigning.l_assigning_end, previousLeavingDate)
                  : isNull(schema.animalAssigning.l_assigning_end),
              ),
            )
            // The assignment created last is the animal's last one: a move creates the next
            // assignment after the previous one, and a correction never changes `created`, so a
            // start moved by a correction does not change the order. The start only breaks a tie.
            .orderBy(
              desc(schema.animalAssigning.created),
              desc(schema.animalAssigning.l_assigning_start),
            )
            .limit(1)
          if (last) {
            // The departure ends this assignment, so it cannot come before its start
            if (l_leaving_date) {
              assertNotBefore(
                l_leaving_date,
                last.l_assigning_start,
                "Departure cannot be before the start of the animal's last herd assignment",
              )
            }
            // The assignment cannot run past the end of its herd, for example after `leaveHerd`
            const [herdEnd] = await tx
              .select({ l_end: schema.herdEnding.l_end })
              .from(schema.herdEnding)
              .where(eq(schema.herdEnding.l_id_herd, last.l_id_herd))
              .limit(1)
            if (
              herdEnd?.l_end &&
              (!l_leaving_date || new Date(l_leaving_date) > new Date(herdEnd.l_end))
            ) {
              throw new Error("Animal assignment cannot extend beyond the end of its herd")
            }
            await tx
              .update(schema.animalAssigning)
              .set({ l_assigning_end: l_leaving_date ?? null, updated })
              .where(
                and(
                  eq(schema.animalAssigning.l_id_animal, l_id_animal),
                  eq(schema.animalAssigning.l_id_herd, last.l_id_herd),
                  eq(schema.animalAssigning.l_assigning_start, last.l_assigning_start),
                ),
              )
          }
        }
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for updateAnimal", { l_id_animal, properties })
  }
}

/**
 * Throws `message` when `date` comes before `reference`; the same moment is allowed.
 */
function assertNotBefore(date: Date | string, reference: Date, message: string): void {
  if (new Date(date).getTime() < reference.getTime()) {
    throw new Error(message)
  }
}

/**
 * Works out the arrival that an update of an animal leads to, and moves the arrival there.
 *
 * An animal born on the farm arrives on its birth date: a corrected birth date moves the arrival,
 * an arrival date that differs from the birth date is refused, and an animal of unknown birth date
 * gets its arrival date as birth date. Any other animal arrives on its own arrival date.
 *
 * @param newLeavingDate - The departure set by the same update, or `undefined` when it keeps its
 *   departure.
 * @returns The birth date to store when it follows from the arrival, otherwise `undefined`.
 */
async function updateArrival(
  tx: FdmType,
  l_id_animal: schema.animalsTypeSelect["l_id_animal"],
  properties: {
    l_birth_date?: schema.animalsTypeInsert["l_birth_date"]
    l_arriving_date?: schema.animalArrivingTypeInsert["l_arriving_date"]
    l_arriving_method?: schema.animalArrivingTypeInsert["l_arriving_method"]
  },
  newLeavingDate: Date | null | undefined,
): Promise<Date | undefined> {
  const [current] = await tx
    .select({
      l_birth_date: schema.animals.l_birth_date,
      l_arriving_date: schema.animalArriving.l_arriving_date,
      l_arriving_method: schema.animalArriving.l_arriving_method,
    })
    .from(schema.animals)
    .innerJoin(
      schema.animalArriving,
      eq(schema.animals.l_id_animal, schema.animalArriving.l_id_animal),
    )
    .where(eq(schema.animals.l_id_animal, l_id_animal))
    .limit(1)
  if (!current) {
    throw new Error("Animal does not exist")
  }

  const method = properties.l_arriving_method ?? current.l_arriving_method
  const birthDate =
    properties.l_birth_date !== undefined
      ? properties.l_birth_date && new Date(properties.l_birth_date)
      : current.l_birth_date
  const requestedArrival = properties.l_arriving_date
    ? new Date(properties.l_arriving_date)
    : undefined

  let arrivalDate = requestedArrival ?? current.l_arriving_date
  let birthDateToStore: Date | undefined
  if (method === "born") {
    if (birthDate) {
      if (requestedArrival && requestedArrival.getTime() !== birthDate.getTime()) {
        throw new Error(
          "l_birth_date and l_arriving_date must be equal when l_arriving_method is 'born'",
        )
      }
      arrivalDate = birthDate
    } else if (arrivalDate) {
      birthDateToStore = arrivalDate
    }
  }

  if (arrivalDate && arrivalDate.getTime() !== current.l_arriving_date?.getTime()) {
    await moveArrival(tx, l_id_animal, arrivalDate, newLeavingDate)
  }
  if (method !== current.l_arriving_method) {
    await tx
      .update(schema.animalArriving)
      .set({ l_arriving_method: method, updated: new Date() })
      .where(eq(schema.animalArriving.l_id_animal, l_id_animal))
  }
  return birthDateToStore
}

/**
 * Moves the arrival of an animal, together with the start of its first herd assignment, so the
 * animal joins its first herd on the day it arrives. Runs under the farm lock.
 *
 * A departure set by the same update counts instead of the stored one, also for the end of an
 * assignment that ends at the stored departure, as the departure moves that end along.
 *
 * @throws When the new date is after the departure, after the end of the first assignment or the
 *   start of a later one, or on a day the herd of the first assignment does not run.
 */
async function moveArrival(
  tx: FdmType,
  l_id_animal: schema.animalsTypeSelect["l_id_animal"],
  arrivalDate: Date,
  newLeavingDate: Date | null | undefined,
): Promise<void> {
  const [leaving] = await tx
    .select({ l_leaving_date: schema.animalLeaving.l_leaving_date })
    .from(schema.animalLeaving)
    .where(eq(schema.animalLeaving.l_id_animal, l_id_animal))
    .limit(1)
  const storedLeavingDate = leaving?.l_leaving_date ?? null
  const leavingDate = newLeavingDate !== undefined ? newLeavingDate : storedLeavingDate
  if (leavingDate) {
    assertNotBefore(leavingDate, arrivalDate, "Arrival cannot be after the departure")
  }

  const assignments = await tx
    .select({
      l_id_herd: schema.animalAssigning.l_id_herd,
      l_assigning_start: schema.animalAssigning.l_assigning_start,
      l_assigning_end: schema.animalAssigning.l_assigning_end,
    })
    .from(schema.animalAssigning)
    .where(eq(schema.animalAssigning.l_id_animal, l_id_animal))
    .orderBy(asc(schema.animalAssigning.l_assigning_start), asc(schema.animalAssigning.created))
  const [first, ...later] = assignments
  if (first) {
    const endsAtDeparture =
      newLeavingDate !== undefined &&
      first.l_assigning_end !== null &&
      storedLeavingDate !== null &&
      first.l_assigning_end.getTime() === new Date(storedLeavingDate).getTime()
    const firstEnd = endsAtDeparture ? newLeavingDate : first.l_assigning_end
    if (firstEnd) {
      assertNotBefore(
        firstEnd,
        arrivalDate,
        "Arrival cannot be after the end of the animal's first herd assignment",
      )
    }
    if (later.some((a) => a.l_assigning_start < arrivalDate)) {
      throw new Error("Arrival cannot come after a later move of the animal")
    }
    // The animal joins its first herd on the new date, so that herd must run then
    await assertHerdRunsOn(tx, first.l_id_herd, arrivalDate)
    await tx
      .update(schema.animalAssigning)
      .set({ l_assigning_start: arrivalDate, updated: new Date() })
      .where(
        and(
          eq(schema.animalAssigning.l_id_animal, l_id_animal),
          eq(schema.animalAssigning.l_id_herd, first.l_id_herd),
          eq(schema.animalAssigning.l_assigning_start, first.l_assigning_start),
        ),
      )
  }

  await tx
    .update(schema.animalArriving)
    .set({ l_arriving_date: arrivalDate, updated: new Date() })
    .where(eq(schema.animalArriving.l_id_animal, l_id_animal))
}

/**
 * Hard-deletes an animal and all of its own history rows (`animal_arriving`,
 * `animal_assigning`, `animal_leaving`, `animal_milking`, `animal_feeding`).
 * This erases the animal's record entirely — to record that an animal left
 * the farm while preserving its history, use {@link updateAnimal} with
 * `l_leaving_date`/`l_leaving_method` instead.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal removing the animal.
 * @param l_id_animal - Animal ID.
 */
export async function removeAnimal(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_animal: schema.animalsTypeSelect["l_id_animal"],
): Promise<void> {
  try {
    await checkPermission(fdm, "animal", "write", l_id_animal, principal_id, "removeAnimal")

    await fdm.transaction(async (tx) => {
      await tx.delete(schema.animalMilking).where(eq(schema.animalMilking.l_id_animal, l_id_animal))
      await tx.delete(schema.animalFeeding).where(eq(schema.animalFeeding.l_id_animal, l_id_animal))
      await tx.delete(schema.animalLeaving).where(eq(schema.animalLeaving.l_id_animal, l_id_animal))
      await tx
        .delete(schema.animalAssigning)
        .where(eq(schema.animalAssigning.l_id_animal, l_id_animal))
      await tx
        .delete(schema.animalArriving)
        .where(eq(schema.animalArriving.l_id_animal, l_id_animal))
      await tx.delete(schema.animals).where(eq(schema.animals.l_id_animal, l_id_animal))
    })
  } catch (err) {
    throw handleError(err, "Exception for removeAnimal", { l_id_animal })
  }
}

/**
 * Adds `count` new animals to a herd with shared default attributes.
 * Pure add — does not remove or reassign any existing animals. Use
 * {@link leaveHerd} or an explicit individual departure when animals leave.
 * The new animals have an unknown sex, unless the category of the herd allows one sex only.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal executing the bulk add.
 * @param l_id_herd - Herd ID to add the new animals to.
 * @param count - Number of new animals to create.
 * @param defaults - Optional default attributes shared by all newly created animals, and
 *   `l_arriving_date`: the date the animals arrived on the farm and joined the herd (default:
 *   now). The herd must run on that date.
 * @param options - Optional `expected_count`: the number of animals the caller saw in the herd.
 *   When the herd holds a different number now, nothing is added, so two changes made from the
 *   same stale count don't both apply.
 * @returns IDs of the newly created animals.
 */
export async function addAnimalsToHerd(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  count: number,
  defaults?: {
    l_specie?: schema.animalsTypeInsert["l_specie"]
    l_breed?: schema.animalsTypeInsert["l_breed"]
    l_arriving_method?: schema.animalArrivingTypeInsert["l_arriving_method"]
    l_arriving_date?: schema.animalArrivingTypeInsert["l_arriving_date"]
  },
  options?: { expected_count?: number },
): Promise<string[]> {
  try {
    await checkPermission(fdm, "herd", "write", l_id_herd, principal_id, "addAnimalsToHerd")
    assertAnimalCount(count)

    return await fdm.transaction(async (tx) => {
      const now = new Date()
      const l_arriving_date = defaults?.l_arriving_date ?? now
      await lockFarmOf(tx, { l_id_herd })
      // The caller saw the count of now, also when the animals arrived earlier
      await assertExpectedCount(tx, l_id_herd, now, options?.expected_count)
      // The new animals join on their arrival and stay in the herd, so it must run from then on
      // without an end date
      const b_id_farm = await assertHerdRunsOn(tx, l_id_herd, l_arriving_date, null)
      const category = await getHerdCategory(tx, l_id_herd)
      const l_specie = defaults?.l_specie ?? category.l_specie
      assertAnimalMatchesCategory(category, l_specie, null)
      const firstWorknumber = await getNextWorknumber(tx, b_id_farm)
      assertWorknumberRange(firstWorknumber, count)

      const animalIds = buildAnimalRows(
        count,
        l_id_herd,
        b_id_farm,
        l_arriving_date,
        firstWorknumber,
        {
          l_breed: defaults?.l_breed,
          l_arriving_method: defaults?.l_arriving_method,
          l_specie,
          l_sex: getAnimalSexForCategory(category, null),
        },
      )

      if (animalIds.length > 0) {
        await tx.insert(schema.animals).values(animalIds.map((r) => r.animalRow))
        await tx.insert(schema.animalArriving).values(animalIds.map((r) => r.arrivingRow))
        await tx.insert(schema.animalAssigning).values(animalIds.map((r) => r.assigningRow))
      }

      return animalIds.map((r) => r.l_id_animal)
    })
  } catch (err) {
    throw handleError(err, "Exception for addAnimalsToHerd", { l_id_herd, count })
  }
}

/**
 * Returns the next automatic work number of a farm: one above the highest numeric work number of
 * all animals that ever arrived on the farm, and at least 10001. Numbers of departed animals count
 * too, so an automatic number is never handed out twice. Automatic numbers have 5 digits, while a
 * work number taken from a Dutch life number has 4, so the two never collide.
 */
async function getNextWorknumber(
  tx: FdmType,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
): Promise<number> {
  const rows = await tx
    .select({ l_id_worknumber: schema.animals.l_id_worknumber })
    .from(schema.animals)
    .innerJoin(
      schema.animalArriving,
      and(
        eq(schema.animals.l_id_animal, schema.animalArriving.l_id_animal),
        eq(schema.animalArriving.b_id_farm, b_id_farm),
      ),
    )

  let nextWorknumber = 10001
  for (const row of rows) {
    // Every number that can be counted exactly counts, also one the allocator made itself. A number
    // typed in by hand that is too large to count exactly is skipped: the allocator never makes it.
    // When the next number is no longer exact, the callers refuse to allocate (assertWorknumberRange)
    if (row.l_id_worknumber && /^\d+$/.test(row.l_id_worknumber)) {
      const worknumber = Number(row.l_id_worknumber)
      if (Number.isSafeInteger(worknumber)) {
        nextWorknumber = Math.max(nextWorknumber, worknumber + 1)
      }
    }
  }

  return nextWorknumber
}

/**
 * Checks the number of animals for a bulk operation.
 *
 * @param count - The number of animals.
 * @throws When the count is not a whole number of 0 or more.
 */
function assertAnimalCount(count: number): void {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error(`Invalid number of animals: ${count}`)
  }
}

/**
 * Checks that a herd still holds the number of animals the caller saw, counted as the census
 * does: animals in the herd on `date` that have not left by then. Run it after the farm lock.
 *
 * @param tx - The transaction.
 * @param l_id_herd - The herd.
 * @param date - The date to count on.
 * @param expected_count - The number the caller saw; nothing is checked when it is undefined.
 * @throws When the herd holds a different number of animals.
 */
async function assertExpectedCount(
  tx: FdmType,
  l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  date: Date,
  expected_count: number | undefined,
): Promise<void> {
  if (expected_count === undefined) return
  const [row] = await tx
    .select({ n: count() })
    .from(schema.animalAssigning)
    .leftJoin(
      schema.animalLeaving,
      eq(schema.animalAssigning.l_id_animal, schema.animalLeaving.l_id_animal),
    )
    .where(
      and(
        eq(schema.animalAssigning.l_id_herd, l_id_herd),
        activeAssignmentOn(date),
        notDepartedBy(date),
      ),
    )
  if (Number(row?.n ?? 0) !== expected_count) {
    throw new Error("Number of animals in the herd has changed")
  }
}

/**
 * Checks that a range of automatic work numbers can be counted exactly.
 *
 * @param firstWorknumber - The first work number of the range.
 * @param count - The number of animals in the range.
 * @throws When the last number of the range is too large to count from exactly.
 */
function assertWorknumberRange(firstWorknumber: number, count: number): void {
  // Check the first number itself, and add `count - 1` in one step: past the largest exact
  // number, adding 1 and subtracting 1 again can round back into the exact range
  if (
    count > 0 &&
    (!Number.isSafeInteger(firstWorknumber) || !Number.isSafeInteger(firstWorknumber + (count - 1)))
  ) {
    throw new Error("No automatic work numbers left for this many animals")
  }
}

/**
 * Checks that none of the animals has a herd assignment that starts after a date, such as a move
 * to another herd recorded for later. A departure or a herd ending on that date would otherwise
 * leave that later assignment behind.
 *
 * @param tx - The transaction.
 * @param l_id_animals - The animals.
 * @param date - The date of the departure.
 * @throws When an animal has an assignment that starts after the date.
 */
async function assertNoMoveAfter(
  tx: FdmType,
  l_id_animals: schema.animalsTypeSelect["l_id_animal"][],
  date: Date,
): Promise<void> {
  if (l_id_animals.length === 0) return
  const assignments = await tx
    .select({
      l_id_animal: schema.animalAssigning.l_id_animal,
      l_assigning_start: schema.animalAssigning.l_assigning_start,
    })
    .from(schema.animalAssigning)
    .where(inArray(schema.animalAssigning.l_id_animal, l_id_animals))
    .orderBy(asc(schema.animalAssigning.l_assigning_start), asc(schema.animalAssigning.created))

  // A move is any assignment after the animal's first one (its arrival in a herd), also one that
  // starts at the same moment as the arrival
  const seen = new Set<string>()
  for (const row of assignments) {
    if (!seen.has(row.l_id_animal)) {
      seen.add(row.l_id_animal)
    } else if (row.l_assigning_start.getTime() > date.getTime()) {
      throw new Error(
        `Departure cannot be before the move to another herd on ${row.l_assigning_start.toISOString()}`,
      )
    }
  }
}

/**
 * Checks that no other animal still on the farm uses the work number or life number. Animals with
 * a leaving date in the past don't count, so their numbers can be used again.
 */
async function assertIdentifierAvailable(
  tx: FdmType,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  column: "l_id_worknumber" | "l_id_eartag",
  value: string,
  exceptAnimalId?: schema.animalsTypeSelect["l_id_animal"],
): Promise<void> {
  const rows = await tx
    .select({ l_id_animal: schema.animals.l_id_animal })
    .from(schema.animals)
    .innerJoin(
      schema.animalArriving,
      and(
        eq(schema.animals.l_id_animal, schema.animalArriving.l_id_animal),
        eq(schema.animalArriving.b_id_farm, b_id_farm),
      ),
    )
    .leftJoin(
      schema.animalLeaving,
      eq(schema.animals.l_id_animal, schema.animalLeaving.l_id_animal),
    )
    .where(
      and(
        eq(schema.animals[column], value),
        exceptAnimalId ? ne(schema.animals.l_id_animal, exceptAnimalId) : undefined,
        or(
          isNull(schema.animalLeaving.l_leaving_date),
          gt(schema.animalLeaving.l_leaving_date, new Date()),
        ),
      ),
    )
    .limit(1)

  if (rows.length > 0) {
    const label = column === "l_id_worknumber" ? "Work number" : "Life number"
    throw new Error(`${label} ${value} is already used by another animal on farm ${b_id_farm}`)
  }
}

/**
 * Checks and normalizes the life number of an animal. For cattle, a Dutch life number must pass
 * {@link parseCattleEartag} and is stored as `NL` followed by its digits; its work number is
 * returned as well. Other species and foreign life numbers are only trimmed.
 */
function normalizeEartag(
  l_id_eartag: string,
  l_specie: schema.animalsTypeSelect["l_specie"],
): { l_id_eartag: string | null; worknumber: string | null } {
  const trimmed = l_id_eartag.trim()
  if (!trimmed || l_specie !== "cattle") {
    return { l_id_eartag: trimmed || null, worknumber: null }
  }

  const result = parseCattleEartag(trimmed)
  if (result.kind === "invalid") {
    throw new Error(
      result.reason === "check_digit"
        ? `Life number ${trimmed} has an invalid check digit`
        : `Life number ${trimmed} is not a valid Dutch cattle life number`,
    )
  }
  if (result.kind === "foreign") {
    return { l_id_eartag: result.eartag, worknumber: null }
  }
  return { l_id_eartag: result.eartag, worknumber: result.worknumber }
}

/**
 * Builds the insert rows for `count` new placeholder animals arriving onto a
 * farm and assigned into a herd, sharing default attributes. Used by both
 * {@link addAnimalsToHerd} and {@link createHerdWithAnimals}.
 */
function buildAnimalRows(
  count: number,
  l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  l_arriving_date: Date,
  firstWorknumber: number,
  defaults?: {
    l_specie?: schema.animalsTypeInsert["l_specie"]
    l_breed?: schema.animalsTypeInsert["l_breed"]
    l_sex?: schema.animalsTypeInsert["l_sex"]
    l_arriving_method?: schema.animalArrivingTypeInsert["l_arriving_method"]
  },
): Array<{
  l_id_animal: string
  animalRow: typeof schema.animals.$inferInsert
  arrivingRow: typeof schema.animalArriving.$inferInsert
  assigningRow: typeof schema.animalAssigning.$inferInsert
}> {
  const rows: ReturnType<typeof buildAnimalRows> = []

  for (let i = 0; i < count; i++) {
    const l_id_animal = createId()

    rows.push({
      l_id_animal,
      animalRow: {
        l_id_animal,
        l_id_worknumber: String(firstWorknumber + i),
        l_specie: defaults?.l_specie ?? "cattle",
        l_breed: defaults?.l_breed ?? null,
        l_sex: defaults?.l_sex ?? null,
      },
      arrivingRow: {
        l_id_animal,
        b_id_farm,
        l_arriving_date,
        l_arriving_method: defaults?.l_arriving_method ?? "born",
      },
      assigningRow: {
        l_id_animal,
        l_id_herd,
        l_assigning_start: l_arriving_date,
        l_assigning_end: null,
      },
    })
  }

  return rows
}

/**
 * Lowers the count of active animals assigned to a herd without emptying the
 * entire herd or hard-deleting records. Closes the `count` most recently
 * opened active assignments and writes `animal_leaving` rows. Prefers animals
 * without an ear tag so placeholder animals leave before identified ones.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal performing the reduction.
 * @param l_id_herd - Herd ID.
 * @param count - Number of animals to remove from the herd.
 * @param properties - Optional leaving date and leaving method.
 * @param options - Optional `expected_count`: the number of animals the caller saw in the herd,
 *   counted on the leaving date (today when no date is given). When the herd holds a different
 *   number on that date, no animal leaves, so two changes made from the same stale count don't
 *   both apply, also when both schedule a departure in the future.
 * @returns IDs of the animals marked as leaving.
 */
export async function removeAnimalsFromHerd(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  count: number,
  properties?: {
    l_leaving_date?: schema.animalLeavingTypeInsert["l_leaving_date"]
    l_leaving_method?: schema.animalLeavingTypeInsert["l_leaving_method"]
  },
  options?: { expected_count?: number },
): Promise<string[]> {
  try {
    // Before the transaction, so a denied attempt stays in the audit log
    await checkPermission(fdm, "herd", "write", l_id_herd, principal_id, "removeAnimalsFromHerd")
    return await fdm.transaction(async (tx) => {
      assertAnimalCount(count)
      if (count === 0) {
        return []
      }

      // Serialize with every other livestock change on this farm, so two reductions don't pick
      // the same animals. Animals that already have a departure (also one in the future) are
      // leaving anyway and are not picked again; animals that only join later can't leave yet.
      await lockFarmOf(tx, { l_id_herd })
      const leavingDate = properties?.l_leaving_date ?? new Date()
      // Counted on the leaving date: an animal scheduled to leave by then no longer counts
      await assertExpectedCount(tx, l_id_herd, leavingDate, options?.expected_count)

      const activeAssignments = await tx
        .select({
          l_id_animal: schema.animalAssigning.l_id_animal,
          l_assigning_start: schema.animalAssigning.l_assigning_start,
          l_id_eartag: schema.animals.l_id_eartag,
          created: schema.animals.created,
        })
        .from(schema.animalAssigning)
        .innerJoin(
          schema.animals,
          eq(schema.animalAssigning.l_id_animal, schema.animals.l_id_animal),
        )
        .leftJoin(
          schema.animalLeaving,
          eq(schema.animalAssigning.l_id_animal, schema.animalLeaving.l_id_animal),
        )
        .where(
          and(
            eq(schema.animalAssigning.l_id_herd, l_id_herd),
            isNull(schema.animalAssigning.l_assigning_end),
            isNull(schema.animalLeaving.l_leaving_date),
            lte(schema.animalAssigning.l_assigning_start, leavingDate),
          ),
        )

      if (count > activeAssignments.length) {
        throw new Error(
          `Count to remove (${count}) exceeds current active census (${activeAssignments.length})`,
        )
      }

      // Sort: placeholder animals (no eartag) first, then by most recently opened assignment
      const sorted = [...activeAssignments].sort((a, b) => {
        const aHasNoEartag = a.l_id_eartag === null || a.l_id_eartag === undefined ? 1 : 0
        const bHasNoEartag = b.l_id_eartag === null || b.l_id_eartag === undefined ? 1 : 0
        if (aHasNoEartag !== bHasNoEartag) {
          return bHasNoEartag - aHasNoEartag // 1 before 0
        }
        const aTime = a.l_assigning_start ? new Date(a.l_assigning_start).getTime() : 0
        const bTime = b.l_assigning_start ? new Date(b.l_assigning_start).getTime() : 0
        if (aTime !== bTime) {
          return bTime - aTime // descending
        }
        const aCreated = a.created ? new Date(a.created).getTime() : 0
        const bCreated = b.created ? new Date(b.created).getTime() : 0
        return bCreated - aCreated
      })

      const toRemove = sorted.slice(0, count)
      const animalIds = toRemove.map((row) => row.l_id_animal)
      const now = new Date()

      await tx
        .insert(schema.animalLeaving)
        .values(
          animalIds.map((l_id_animal) => ({
            l_id_animal,
            l_leaving_date: leavingDate,
            l_leaving_method: properties?.l_leaving_method ?? null,
          })),
        )
        .onConflictDoUpdate({
          target: schema.animalLeaving.l_id_animal,
          set: {
            l_leaving_date: leavingDate,
            l_leaving_method: properties?.l_leaving_method ?? null,
            updated: now,
          },
        })

      await tx
        .update(schema.animalAssigning)
        .set({ l_assigning_end: leavingDate, updated: now })
        .where(
          and(
            eq(schema.animalAssigning.l_id_herd, l_id_herd),
            inArray(schema.animalAssigning.l_id_animal, animalIds),
            isNull(schema.animalAssigning.l_assigning_end),
          ),
        )

      return animalIds
    })
  } catch (err) {
    throw handleError(err, "Exception for removeAnimalsFromHerd", { l_id_herd, count })
  }
}

/**
 * Hard-deletes multiple animals and all of their own history rows in one call
 * (`animal_arriving`, `animal_assigning`, `animal_leaving`, `animal_milking`,
 * `animal_feeding`). The caller explicitly chooses which animals to remove.
 * To record that animals left the farm while preserving history, use
 * {@link updateAnimal} with `l_leaving_date`/`l_leaving_method` for each
 * animal instead.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal removing the animals.
 * @param l_id_animals - IDs of the animals to remove.
 */
export async function removeAnimals(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_animals: schema.animalsTypeSelect["l_id_animal"][],
): Promise<void> {
  try {
    await Promise.all(
      l_id_animals.map((l_id_animal) =>
        checkPermission(fdm, "animal", "write", l_id_animal, principal_id, "removeAnimals"),
      ),
    )

    if (l_id_animals.length === 0) {
      return
    }

    await fdm.transaction(async (tx) => {
      await tx
        .delete(schema.animalMilking)
        .where(inArray(schema.animalMilking.l_id_animal, l_id_animals))
      await tx
        .delete(schema.animalFeeding)
        .where(inArray(schema.animalFeeding.l_id_animal, l_id_animals))
      await tx
        .delete(schema.animalLeaving)
        .where(inArray(schema.animalLeaving.l_id_animal, l_id_animals))
      await tx
        .delete(schema.animalAssigning)
        .where(inArray(schema.animalAssigning.l_id_animal, l_id_animals))
      await tx
        .delete(schema.animalArriving)
        .where(inArray(schema.animalArriving.l_id_animal, l_id_animals))
      await tx.delete(schema.animals).where(inArray(schema.animals.l_id_animal, l_id_animals))
    })
  } catch (err) {
    throw handleError(err, "Exception for removeAnimals", { l_id_animals })
  }
}

/**
 * Returns a lookup of the animal category of a herd that reads each herd only once.
 */
function herdCategoryLookup(tx: FdmType): (l_id_herd: string) => Promise<AnimalCategory> {
  const categories = new Map<string, AnimalCategory>()
  return async (l_id_herd) => {
    let category = categories.get(l_id_herd)
    if (!category) {
      category = await getHerdCategory(tx, l_id_herd)
      categories.set(l_id_herd, category)
    }
    return category
  }
}

/**
 * Returns the assignment an animal is in after a moment: the first assignment that starts on or
 * after it. An empty assignment (two moves on the same day) covers no time and is skipped.
 */
function assignmentAfter<T extends { l_assigning_start: Date; l_assigning_end: Date | null }>(
  assignments: T[],
  moment: Date | null,
): T | undefined {
  if (!moment) {
    return undefined
  }
  return assignments
    .filter(
      (row) =>
        row.l_assigning_start >= moment &&
        (row.l_assigning_end === null || row.l_assigning_end > row.l_assigning_start),
    )
    .sort((a, b) => a.l_assigning_start.getTime() - b.l_assigning_start.getTime())[0]
}

/**
 * Checks the category moves around an assignment of an animal to a herd: from the herd it is in
 * before (if any) into this herd, and from this herd into the herd it is in after (if any). Without
 * a herd before, the animal arrives in this herd.
 *
 * @returns The sex of the animal after these moves: set when it was unknown and only one sex can
 *   make them.
 * @throws When the animal can't make one of the moves.
 */
async function assertAssignmentMoves(
  categoryOf: (l_id_herd: string) => Promise<AnimalCategory>,
  herds: { before?: string; herd: string; after?: string },
  l_sex: AnimalSex | null,
): Promise<AnimalSex | null> {
  const category = await categoryOf(herds.herd)
  let sex = herds.before
    ? assertAnimalCategoryMove((await categoryOf(herds.before)).l_id_category, category, l_sex)
    : getAnimalSexForCategory(category, l_sex)
  if (herds.after) {
    sex = assertAnimalCategoryMove(category.l_id_category, await categoryOf(herds.after), sex)
  }
  return sex
}

/**
 * Moves an animal to another herd: closes the animal's current herd assignment (if any) at
 * `l_assigning_start` and opens a new one in the target herd, so the history of the animal is
 * kept. The caller chooses the herd, also when the farm has several herds of the same category.
 *
 * An animal has no category of its own; it takes the category of its herd. Moving it to a herd of
 * another category, for example a heifer that calves and joins the dairy cows, changes its
 * category. The animal must fit the category of the target herd, and must be able to move from the
 * category of its current herd to it (see `checkAnimalCategoryMove`): to an older age group or
 * production stage of the same species, depending on its sex. For a move in the past, it must also
 * be able to move on to the herd it moved to later. When the sex of the animal is unknown and only
 * one sex can make the move, the animal gets that sex.
 *
 * @param fdm - The FDM instance providing connection to the database.
 * @param principal_id - Identifier of the principal moving the animal.
 * @param l_id_animal - Unique identifier of the animal.
 * @param target_l_id_herd - Identifier of the herd to move the animal into.
 * @param l_assigning_start - Moment of the move. Defaults to now; a date in the past records a
 *   move that already happened.
 * @throws When the animal does not exist or has left the farm by then, is already in the target
 *   herd, or does not fit its category or can't move to it; when the target herd belongs to another farm, has not
 *   started yet or has already ended on that date; or when the date is before the animal's current
 *   herd assignment.
 */
export async function assignAnimalToHerd(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_animal: schema.animalsTypeSelect["l_id_animal"],
  target_l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  l_assigning_start: Date = new Date(),
): Promise<void> {
  try {
    await checkPermission(fdm, "animal", "write", l_id_animal, principal_id, "assignAnimalToHerd")

    await fdm.transaction(async (tx) => {
      // Serialize with every other livestock change on this farm (other moves, bulk moves, a
      // category change of the target herd) before reading anything
      await lockFarmOf(tx, { l_id_animal })

      const rows = await tx
        .select({
          b_id_farm: schema.animalArriving.b_id_farm,
          l_specie: schema.animals.l_specie,
          l_sex: schema.animals.l_sex,
          l_arriving_date: schema.animalArriving.l_arriving_date,
          l_leaving_date: schema.animalLeaving.l_leaving_date,
        })
        .from(schema.animals)
        .innerJoin(
          schema.animalArriving,
          eq(schema.animals.l_id_animal, schema.animalArriving.l_id_animal),
        )
        .leftJoin(
          schema.animalLeaving,
          eq(schema.animals.l_id_animal, schema.animalLeaving.l_id_animal),
        )
        .where(eq(schema.animals.l_id_animal, l_id_animal))
        .limit(1)

      if (rows.length === 0) {
        throw new Error("Animal does not exist")
      }
      const animal = rows[0]
      if (animal.l_leaving_date && animal.l_leaving_date <= l_assigning_start) {
        throw new Error("Animal has left the farm")
      }

      // The assignment the animal is in on the date of the move; for a move in the past this is
      // not always the open one (a departure in the future or a later move may have ended it)
      const assignments = await tx
        .select({
          l_id_herd: schema.animalAssigning.l_id_herd,
          l_assigning_start: schema.animalAssigning.l_assigning_start,
          l_assigning_end: schema.animalAssigning.l_assigning_end,
        })
        .from(schema.animalAssigning)
        .where(eq(schema.animalAssigning.l_id_animal, l_id_animal))
      const current = assignments.find(
        (row) =>
          row.l_assigning_start <= l_assigning_start &&
          (row.l_assigning_end === null || row.l_assigning_end > l_assigning_start),
      )
      if (!current && assignments.length > 0) {
        throw new Error("Move cannot be before the current herd assignment")
      }
      // Also when the animal has no assignment left: it can't join a herd before it arrived
      if (animal.l_arriving_date && l_assigning_start < animal.l_arriving_date) {
        throw new Error("Assignment cannot start before the animal arrived")
      }
      if (current?.l_id_herd === target_l_id_herd) {
        throw new Error(`Animal already belongs to herd ${target_l_id_herd}`)
      }

      // The new assignment keeps the end the old one had, such as a departure in the future, so
      // the target herd must run until then
      const l_assigning_end = current ? current.l_assigning_end : (animal.l_leaving_date ?? null)
      const herdFarm = await assertHerdRunsOn(
        tx,
        target_l_id_herd,
        l_assigning_start,
        l_assigning_end,
      )
      if (herdFarm !== animal.b_id_farm) {
        throw new Error(`Herd ${target_l_id_herd} does not belong to the animal's farm`)
      }

      const categoryOf = herdCategoryLookup(tx)
      // The animal moves on from its current herd, and for a move in the past also on into the
      // herd it moved to later. Checked before the category fit, so a move the animal's sex
      // can't make is reported as such
      const l_sex = await assertAssignmentMoves(
        categoryOf,
        {
          before: current?.l_id_herd,
          herd: target_l_id_herd,
          after: current
            ? assignmentAfter(assignments, current.l_assigning_end)?.l_id_herd
            : undefined,
        },
        animal.l_sex,
      )
      assertAnimalMatchesCategory(await categoryOf(target_l_id_herd), animal.l_specie, l_sex)
      if (l_sex && l_sex !== animal.l_sex) {
        await tx
          .update(schema.animals)
          .set({ l_sex, updated: new Date() })
          .where(eq(schema.animals.l_id_animal, l_id_animal))
      }

      if (current) {
        await tx
          .update(schema.animalAssigning)
          .set({ l_assigning_end: l_assigning_start, updated: new Date() })
          .where(
            and(
              eq(schema.animalAssigning.l_id_animal, l_id_animal),
              eq(schema.animalAssigning.l_id_herd, current.l_id_herd),
              eq(schema.animalAssigning.l_assigning_start, current.l_assigning_start),
            ),
          )
      }

      await tx.insert(schema.animalAssigning).values({
        l_id_animal,
        l_id_herd: target_l_id_herd,
        l_assigning_start,
        l_assigning_end,
        created: writtenAt(),
      })
    })
  } catch (err) {
    throw handleError(err, "Exception for assignAnimalToHerd", {
      l_id_animal,
      target_l_id_herd,
      l_assigning_start,
    })
  }
}

/**
 * Ends a herd and records every currently assigned animal as leaving the farm.
 * Animal and assignment history is preserved; no animal is selected implicitly.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal ending the herd.
 * @param l_id_herd - Herd to end.
 * @param l_leaving_date - Date on which the herd and its animals leave.
 * @param l_leaving_method - Optional departure method applied to all animals.
 * @returns IDs of the animals marked as leaving.
 */
export async function leaveHerd(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  l_leaving_date: Date = new Date(),
  l_leaving_method?: schema.animalLeavingTypeInsert["l_leaving_method"],
): Promise<schema.animalsTypeSelect["l_id_animal"][]> {
  try {
    // Before the transaction, so a denied attempt stays in the audit log
    await checkPermission(fdm, "herd", "write", l_id_herd, principal_id, "leaveHerd")
    return await fdm.transaction(async (tx) => {
      // Serialize with every other livestock change on this farm before reading anything
      await lockFarmOf(tx, { l_id_herd })

      const herdRows = await tx
        .select({ l_start: schema.herdStarting.l_start })
        .from(schema.herdStarting)
        .where(eq(schema.herdStarting.l_id_herd, l_id_herd))
        .limit(1)

      if (herdRows.length === 0) {
        throw new Error("Herd does not exist")
      }

      if (herdRows[0].l_start && l_leaving_date < herdRows[0].l_start) {
        throw new Error("Herd leaving date cannot be before the herd start date")
      }
      // The recorded grazing of the herd stays within its period
      await assertNoGrazingFrom(tx, l_id_herd, l_leaving_date)

      // The animals in the herd on the leaving date, including those with a departure after it;
      // their departure moves forward to the herd's leaving date
      const activeAssignments = await tx
        .select({
          l_id_animal: schema.animalAssigning.l_id_animal,
          l_assigning_start: schema.animalAssigning.l_assigning_start,
        })
        .from(schema.animalAssigning)
        .leftJoin(
          schema.animalLeaving,
          eq(schema.animalAssigning.l_id_animal, schema.animalLeaving.l_id_animal),
        )
        .where(
          and(
            eq(schema.animalAssigning.l_id_herd, l_id_herd),
            or(
              isNull(schema.animalAssigning.l_assigning_end),
              gt(schema.animalAssigning.l_assigning_end, l_leaving_date),
            ),
            notDepartedBy(l_leaving_date),
          ),
        )

      if (activeAssignments.some((row) => l_leaving_date < row.l_assigning_start)) {
        throw new Error("Herd leaving date cannot be before an active animal assignment")
      }

      const now = new Date()
      const animalIds = activeAssignments.map((row) => row.l_id_animal)
      // An animal that already moves to another herd after the leaving date would keep that move
      await assertNoMoveAfter(tx, animalIds, l_leaving_date)

      if (animalIds.length > 0) {
        await tx
          .insert(schema.animalLeaving)
          .values(
            animalIds.map((l_id_animal) => ({
              l_id_animal,
              l_leaving_date,
              l_leaving_method: l_leaving_method ?? null,
            })),
          )
          .onConflictDoUpdate({
            target: schema.animalLeaving.l_id_animal,
            set: {
              l_leaving_date,
              l_leaving_method: l_leaving_method ?? null,
              updated: now,
            },
          })

        await tx
          .update(schema.animalAssigning)
          .set({ l_assigning_end: l_leaving_date, updated: now })
          .where(
            and(
              eq(schema.animalAssigning.l_id_herd, l_id_herd),
              inArray(schema.animalAssigning.l_id_animal, animalIds),
              or(
                isNull(schema.animalAssigning.l_assigning_end),
                gt(schema.animalAssigning.l_assigning_end, l_leaving_date),
              ),
            ),
          )
      }

      await tx
        .insert(schema.herdEnding)
        .values({ l_id_herd, l_end: l_leaving_date })
        .onConflictDoUpdate({
          target: schema.herdEnding.l_id_herd,
          set: { l_end: l_leaving_date, updated: now },
        })

      return animalIds
    })
  } catch (err) {
    throw handleError(err, "Exception for leaveHerd", { l_id_herd, l_leaving_date })
  }
}

/**
 * Reassigns every currently assigned animal from one herd to another herd.
 * Each source assignment is closed and a new target assignment is opened at
 * the same timestamp, preserving the full assignment history.
 *
 * Every animal must be able to move from the category of the source herd to the category of the
 * target herd, as in {@link assignAnimalToHerd}; otherwise no animal moves. Animals of unknown sex
 * get the sex of a move that only one sex can make.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal performing the reassignment.
 * @param source_l_id_herd - Herd whose active animals move.
 * @param target_l_id_herd - Existing active herd receiving the animals.
 * @param l_reassign_date - Timestamp at which the reassignment happens.
 * @returns IDs of the reassigned animals.
 */
export async function reassignHerdAnimals(
  fdm: FdmType,
  principal_id: PrincipalId,
  source_l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  target_l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  l_reassign_date: Date = new Date(),
): Promise<schema.animalsTypeSelect["l_id_animal"][]> {
  try {
    if (source_l_id_herd === target_l_id_herd) {
      throw new Error("Source and target herd must be different")
    }
    // Before the transaction, so a denied attempt stays in the audit log
    await checkPermission(
      fdm,
      "herd",
      "write",
      source_l_id_herd,
      principal_id,
      "reassignHerdAnimals",
    )
    await checkPermission(
      fdm,
      "herd",
      "write",
      target_l_id_herd,
      principal_id,
      "reassignHerdAnimals",
    )

    return await fdm.transaction(async (tx) => {
      // Serialize with every other livestock change on this farm (such as a single move of one of
      // these animals) before reading the assignments
      const sourceFarm = await lockFarmOf(tx, { l_id_herd: source_l_id_herd })
      if (!sourceFarm) {
        throw new Error("Source or target herd does not exist")
      }
      // The animals in the source herd on the reassignment date, including those with a departure
      // after it; they keep that departure in the target herd
      const activeAssignments = await tx
        .select({
          l_id_animal: schema.animalAssigning.l_id_animal,
          l_assigning_start: schema.animalAssigning.l_assigning_start,
          l_assigning_end: schema.animalAssigning.l_assigning_end,
          l_specie: schema.animals.l_specie,
          l_sex: schema.animals.l_sex,
        })
        .from(schema.animalAssigning)
        .innerJoin(
          schema.animals,
          eq(schema.animalAssigning.l_id_animal, schema.animals.l_id_animal),
        )
        .leftJoin(
          schema.animalLeaving,
          eq(schema.animalAssigning.l_id_animal, schema.animalLeaving.l_id_animal),
        )
        .where(
          and(
            eq(schema.animalAssigning.l_id_herd, source_l_id_herd),
            // Animals that only join the herd later stay in it; they are not in it yet
            lte(schema.animalAssigning.l_assigning_start, l_reassign_date),
            or(
              isNull(schema.animalAssigning.l_assigning_end),
              gt(schema.animalAssigning.l_assigning_end, l_reassign_date),
            ),
            notDepartedBy(l_reassign_date),
          ),
        )

      // The animals keep the end of their assignment in the target herd (open, or their
      // departure), so the target herd must run until the latest of those ends
      const latestEnd = activeAssignments.some((row) => row.l_assigning_end === null)
        ? null
        : activeAssignments.reduce<Date | null>(
            (latest, row) =>
              row.l_assigning_end && (!latest || row.l_assigning_end > latest)
                ? row.l_assigning_end
                : latest,
            null,
          )
      const targetFarm = await assertHerdRunsOn(
        tx,
        target_l_id_herd,
        l_reassign_date,
        activeAssignments.length > 0 ? latestEnd : undefined,
      )
      if (sourceFarm !== targetFarm) {
        throw new Error("Source and target herd must belong to the same farm")
      }

      if (activeAssignments.some((row) => l_reassign_date < row.l_assigning_start)) {
        throw new Error("Reassignment date cannot be before an active animal assignment")
      }

      const categoryOf = herdCategoryLookup(tx)
      const targetCategory = await categoryOf(target_l_id_herd)

      const animalIds = activeAssignments.map((row) => row.l_id_animal)
      if (animalIds.length === 0) {
        return []
      }

      // Every animal must be able to move from the source herd into the target herd, and on into
      // the herd it moves to later, if any; otherwise none of them moves
      const laterAssignments = await tx
        .select({
          l_id_animal: schema.animalAssigning.l_id_animal,
          l_id_herd: schema.animalAssigning.l_id_herd,
          l_assigning_start: schema.animalAssigning.l_assigning_start,
          l_assigning_end: schema.animalAssigning.l_assigning_end,
        })
        .from(schema.animalAssigning)
        .where(
          and(
            inArray(schema.animalAssigning.l_id_animal, animalIds),
            gt(schema.animalAssigning.l_assigning_start, l_reassign_date),
          ),
        )
      const sexChanges = new Map<AnimalSex, string[]>()
      for (const animal of activeAssignments) {
        const after = assignmentAfter(
          laterAssignments.filter((row) => row.l_id_animal === animal.l_id_animal),
          animal.l_assigning_end,
        )
        const l_sex = await assertAssignmentMoves(
          categoryOf,
          { before: source_l_id_herd, herd: target_l_id_herd, after: after?.l_id_herd },
          animal.l_sex,
        )
        assertAnimalMatchesCategory(targetCategory, animal.l_specie, l_sex)
        if (l_sex && l_sex !== animal.l_sex) {
          sexChanges.set(l_sex, [...(sexChanges.get(l_sex) ?? []), animal.l_id_animal])
        }
      }

      const now = new Date()
      await tx
        .update(schema.animalAssigning)
        .set({ l_assigning_end: l_reassign_date, updated: now })
        .where(
          and(
            eq(schema.animalAssigning.l_id_herd, source_l_id_herd),
            inArray(schema.animalAssigning.l_id_animal, animalIds),
            // Only the assignments selected above; a later return of the animal to this herd keeps
            // its own dates
            lte(schema.animalAssigning.l_assigning_start, l_reassign_date),
            or(
              isNull(schema.animalAssigning.l_assigning_end),
              gt(schema.animalAssigning.l_assigning_end, l_reassign_date),
            ),
          ),
        )

      await tx.insert(schema.animalAssigning).values(
        activeAssignments.map((row) => ({
          l_id_animal: row.l_id_animal,
          l_id_herd: target_l_id_herd,
          l_assigning_start: l_reassign_date,
          l_assigning_end: row.l_assigning_end,
          created: writtenAt(),
        })),
      )

      for (const [l_sex, l_id_animals] of sexChanges) {
        await tx
          .update(schema.animals)
          .set({ l_sex, updated: now })
          .where(inArray(schema.animals.l_id_animal, l_id_animals))
      }

      return animalIds
    })
  } catch (err) {
    throw handleError(err, "Exception for reassignHerdAnimals", {
      source_l_id_herd,
      target_l_id_herd,
      l_reassign_date,
    })
  }
}

/**
 * Corrects an existing animal_assigning record, identified by its full
 * composite key. Intended for fixing data-entry errors (wrong herd or
 * dates), not for day-to-day reassignment — use {@link assignAnimalToHerd}
 * for that, which preserves history by closing and opening records instead
 * of mutating one in place.
 *
 * When the herd or start of the assignment changes, the corrected history must still be possible:
 * the animal must be able to move from the herd before the assignment into its herd, and on into
 * the herd after it (see `checkAnimalCategoryMove`). An animal of unknown sex gets the sex of a move
 * that only one sex can make.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal correcting the assignment.
 * @param l_id_animal - Animal ID (part of the composite key).
 * @param l_id_herd - Herd ID identifying the record to correct (part of the composite key).
 * @param l_assigning_start - Assignment start date identifying the record to correct (part of the composite key).
 * @param properties - Fields to correct. If `l_id_herd` is set, the new herd
 * is re-validated to belong to the same farm as the animal.
 */
export async function updateAnimalAssigning(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_animal: schema.animalsTypeSelect["l_id_animal"],
  l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  l_assigning_start: schema.animalAssigningTypeSelect["l_assigning_start"],
  properties: {
    l_id_herd?: schema.animalAssigningTypeInsert["l_id_herd"]
    l_assigning_start?: schema.animalAssigningTypeInsert["l_assigning_start"]
    l_assigning_end?: schema.animalAssigningTypeInsert["l_assigning_end"]
  },
): Promise<void> {
  try {
    await checkPermission(
      fdm,
      "animal",
      "write",
      l_id_animal,
      principal_id,
      "updateAnimalAssigning",
    )

    await fdm.transaction(async (tx) => {
      // Serialize with every other livestock change on this farm, so the checks below hold
      await lockFarmOf(tx, { l_id_animal })

      const assignments = await tx
        .select({
          l_id_herd: schema.animalAssigning.l_id_herd,
          l_assigning_start: schema.animalAssigning.l_assigning_start,
          l_assigning_end: schema.animalAssigning.l_assigning_end,
        })
        .from(schema.animalAssigning)
        .where(eq(schema.animalAssigning.l_id_animal, l_id_animal))
      const isRecord = (row: (typeof assignments)[number]) =>
        row.l_id_herd === l_id_herd &&
        row.l_assigning_start.getTime() === l_assigning_start.getTime()
      const record = assignments.find(isRecord)
      if (!record) {
        throw new Error("Animal assignment record not found")
      }

      const nextHerd = properties.l_id_herd ?? l_id_herd
      const nextStart = properties.l_assigning_start ?? l_assigning_start
      const nextEnd =
        properties.l_assigning_end === undefined
          ? record.l_assigning_end
          : properties.l_assigning_end
      if (nextEnd && nextEnd <= nextStart) {
        throw new Error("Assignment end must be after its start")
      }
      // An animal is in one herd at a time. An empty assignment (two moves on the same day) covers
      // no time, so it overlaps nothing
      const isEmpty = (row: (typeof assignments)[number]) =>
        row.l_assigning_end !== null &&
        row.l_assigning_end.getTime() <= row.l_assigning_start.getTime()
      if (
        assignments.some(
          (row) =>
            !isRecord(row) &&
            !isEmpty(row) &&
            overlapsHalfOpen(nextStart, nextEnd, row.l_assigning_start, row.l_assigning_end),
        )
      ) {
        throw new Error("Assignment overlaps another assignment of this animal")
      }

      // Also an end-only edit: the assignment cannot run past the end of its herd or the
      // animal's departure, whichever comes first. Shortening it is always allowed.
      const [herdEnd] = await tx
        .select({ l_end: schema.herdEnding.l_end })
        .from(schema.herdEnding)
        .where(eq(schema.herdEnding.l_id_herd, nextHerd))
        .limit(1)
      const [leaving] = await tx
        .select({ l_leaving_date: schema.animalLeaving.l_leaving_date })
        .from(schema.animalLeaving)
        .where(eq(schema.animalLeaving.l_id_animal, l_id_animal))
        .limit(1)
      const herdLimit = herdEnd?.l_end ?? null
      const leavingLimit = leaving?.l_leaving_date ?? null
      if (herdLimit && (nextEnd === null || nextEnd > herdLimit)) {
        throw new Error("Assignment cannot extend beyond the end of its herd")
      }
      if (leavingLimit && (nextEnd === null || nextEnd > leavingLimit)) {
        throw new Error("Assignment cannot extend beyond the animal's departure")
      }

      if (properties.l_id_herd || properties.l_assigning_start) {
        const arriving = await tx
          .select({
            b_id_farm: schema.animalArriving.b_id_farm,
            l_arriving_date: schema.animalArriving.l_arriving_date,
          })
          .from(schema.animalArriving)
          .where(eq(schema.animalArriving.l_id_animal, l_id_animal))
          .limit(1)

        // The herd must run when the (corrected) assignment starts
        const herdFarm = await assertHerdRunsOn(tx, nextHerd, nextStart)

        if (arriving.length === 0 || herdFarm !== arriving[0].b_id_farm) {
          throw new Error(`Herd ${nextHerd} does not belong to the animal's farm`)
        }
        if (arriving[0].l_arriving_date && nextStart < arriving[0].l_arriving_date) {
          throw new Error("Assignment cannot start before the animal arrived")
        }
      }

      if (properties.l_id_herd || properties.l_assigning_start) {
        const animal = await tx
          .select({
            l_specie: schema.animals.l_specie,
            l_sex: schema.animals.l_sex,
          })
          .from(schema.animals)
          .where(eq(schema.animals.l_id_animal, l_id_animal))
          .limit(1)

        if (animal.length === 0) {
          throw new Error("Animal does not exist")
        }

        const categoryOf = herdCategoryLookup(tx)
        // The herds the animal is in before and after the assignment, when it starts at `start`
        const others = assignments
          .filter((row) => !isRecord(row) && !isEmpty(row))
          .sort((a, b) => a.l_assigning_start.getTime() - b.l_assigning_start.getTime())
        const around = (start: Date) => ({
          before: others.filter((row) => row.l_assigning_start < start).at(-1)?.l_id_herd,
          after: others.find((row) => row.l_assigning_start >= start)?.l_id_herd,
        })
        const was = around(l_assigning_start)
        const corrected = around(nextStart)
        let l_sex = animal[0].l_sex
        // The corrected history must still be one the animal can live through: from the herd it
        // is in before the corrected assignment, into its herd, and on into the herd after it. A
        // date correction that keeps the herds around it is not checked again, so a history
        // recorded before these rules can still get its dates fixed
        const leavesPosition = was.before !== corrected.before || was.after !== corrected.after
        if (nextHerd !== l_id_herd || leavesPosition) {
          l_sex = await assertAssignmentMoves(
            categoryOf,
            { ...corrected, herd: nextHerd },
            animal[0].l_sex,
          )
        }
        // An assignment that moves to another point in time joins the herds it was between, so
        // the animal must also be able to move from the one straight into the other
        if (leavesPosition && was.before && was.after) {
          l_sex = assertAnimalCategoryMove(
            (await categoryOf(was.before)).l_id_category,
            await categoryOf(was.after),
            l_sex,
          )
        }
        if (properties.l_id_herd) {
          assertAnimalMatchesCategory(
            await categoryOf(properties.l_id_herd),
            animal[0].l_specie,
            l_sex,
          )
        }
        if (l_sex && l_sex !== animal[0].l_sex) {
          await tx
            .update(schema.animals)
            .set({ l_sex, updated: new Date() })
            .where(eq(schema.animals.l_id_animal, l_id_animal))
        }
      }

      const result = await tx
        .update(schema.animalAssigning)
        // Only the documented columns: a key added at runtime (such as another animal) is never
        // written
        .set({
          l_id_herd: properties.l_id_herd,
          l_assigning_start: properties.l_assigning_start,
          l_assigning_end: properties.l_assigning_end,
          updated: new Date(),
        })
        .where(
          and(
            eq(schema.animalAssigning.l_id_animal, l_id_animal),
            eq(schema.animalAssigning.l_id_herd, l_id_herd),
            eq(schema.animalAssigning.l_assigning_start, l_assigning_start),
          ),
        )
        .returning({ l_id_animal: schema.animalAssigning.l_id_animal })

      if (result.length === 0) {
        throw new Error("Animal assignment record not found")
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for updateAnimalAssigning", {
      l_id_animal,
      l_id_herd,
      l_assigning_start,
      properties,
    })
  }
}

/**
 * Hard-deletes an animal_assigning record, identified by its full composite
 * key. True error correction — erases the record entirely, unlike
 * {@link removeAnimals}/{@link assignAnimalToHerd} which close assignments by
 * setting an end date and preserve history.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal removing the assignment record.
 * @param l_id_animal - Animal ID (part of the composite key).
 * @param l_id_herd - Herd ID (part of the composite key).
 * @param l_assigning_start - Assignment start date (part of the composite key).
 */
export async function removeAnimalAssigning(
  fdm: FdmType,
  principal_id: PrincipalId,
  l_id_animal: schema.animalsTypeSelect["l_id_animal"],
  l_id_herd: schema.herdsTypeSelect["l_id_herd"],
  l_assigning_start: schema.animalAssigningTypeSelect["l_assigning_start"],
): Promise<void> {
  try {
    await checkPermission(
      fdm,
      "animal",
      "write",
      l_id_animal,
      principal_id,
      "removeAnimalAssigning",
    )

    const result = await fdm
      .delete(schema.animalAssigning)
      .where(
        and(
          eq(schema.animalAssigning.l_id_animal, l_id_animal),
          eq(schema.animalAssigning.l_id_herd, l_id_herd),
          eq(schema.animalAssigning.l_assigning_start, l_assigning_start),
        ),
      )
      .returning({ l_id_animal: schema.animalAssigning.l_id_animal })

    if (result.length === 0) {
      throw new Error("Animal assignment record not found")
    }
  } catch (err) {
    throw handleError(err, "Exception for removeAnimalAssigning", {
      l_id_animal,
      l_id_herd,
      l_assigning_start,
    })
  }
}

/**
 * Creates a new herd on a farm together with `count` new animals sharing the
 * same default attributes, in a single transaction. Convenience wrapper
 * combining herd creation with {@link addAnimalsToHerd}'s bulk-insert logic.
 * The new animals have an unknown sex, unless the category allows one sex only.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal creating the herd and animals.
 * @param b_id_farm - Farm to create the herd on.
 * @param herdProperties - Herd properties: the animal category (required, enabled for the farm),
 *   and optionally the name and start date. Without a start date the herd has no known start.
 * @param count - Number of new animals to create in the herd.
 * @param animalProperties - Optional default attributes shared by all newly created animals, and
 *   `l_arriving_date`: the date the animals arrived on the farm and joined the herd (default: now).
 *   The herd must run on that date.
 * @returns The new herd ID and the IDs of the newly created animals.
 */
export async function createHerdWithAnimals(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  herdProperties: {
    l_herd_name?: schema.herdsTypeInsert["l_herd_name"]
    l_id_category: schema.herdsTypeInsert["l_id_category"]
    l_start?: schema.herdStartingTypeInsert["l_start"]
  },
  count: number,
  animalProperties?: {
    l_specie?: schema.animalsTypeInsert["l_specie"]
    l_breed?: schema.animalsTypeInsert["l_breed"]
    l_arriving_method?: schema.animalArrivingTypeInsert["l_arriving_method"]
    l_arriving_date?: schema.animalArrivingTypeInsert["l_arriving_date"]
  },
): Promise<{ l_id_herd: string; l_id_animals: string[] }> {
  try {
    await checkPermission(fdm, "farm", "write", b_id_farm, principal_id, "createHerdWithAnimals")
    assertAnimalCount(count)

    return await fdm.transaction(async (tx) => {
      const l_arriving_date = animalProperties?.l_arriving_date ?? new Date()
      await lockFarm(tx, b_id_farm)

      const category = await getAnimalCategory(tx, herdProperties.l_id_category, b_id_farm)
      const l_id_herd = await insertHerd(tx, b_id_farm, herdProperties)
      // The animals join the herd on their arrival, so the herd must run on that date
      if (count > 0) {
        await assertHerdRunsOn(tx, l_id_herd, l_arriving_date)
      }

      const firstWorknumber = await getNextWorknumber(tx, b_id_farm)
      assertWorknumberRange(firstWorknumber, count)
      const l_specie = animalProperties?.l_specie ?? category.l_specie
      assertAnimalMatchesCategory(category, l_specie, null)
      const animalRows = buildAnimalRows(
        count,
        l_id_herd,
        b_id_farm,
        l_arriving_date,
        firstWorknumber,
        {
          l_breed: animalProperties?.l_breed,
          l_arriving_method: animalProperties?.l_arriving_method,
          l_specie,
          l_sex: getAnimalSexForCategory(category, null),
        },
      )

      if (animalRows.length > 0) {
        await tx.insert(schema.animals).values(animalRows.map((r) => r.animalRow))
        await tx.insert(schema.animalArriving).values(animalRows.map((r) => r.arrivingRow))
        await tx.insert(schema.animalAssigning).values(animalRows.map((r) => r.assigningRow))
      }

      return { l_id_herd, l_id_animals: animalRows.map((r) => r.l_id_animal) }
    })
  } catch (err) {
    throw handleError(err, "Exception for createHerdWithAnimals", {
      b_id_farm,
      herdProperties,
      count,
    })
  }
}

/**
 * Computes the derived statutory livestock census (active animal count per herd category) for a farm at a specific evaluation date.
 *
 * @param fdm - The FDM instance providing connection to the database.
 * @param principal_id - Identifier of the principal requesting the census.
 * @param b_id_farm - Farm ID.
 * @param atDate - Target evaluation date (defaults to current timestamp).
 * @returns Array of HerdCensus objects containing herd ID, name, category, and animal count.
 */
export async function getCensusForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  atDate = new Date(),
): Promise<HerdCensus[]> {
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "getCensusForFarm")

    const rows = await fdm
      .select({
        l_id_herd: schema.herds.l_id_herd,
        l_herd_name: schema.herds.l_herd_name,
        l_id_category: schema.herds.l_id_category,
        l_category: schema.animalCategoriesCatalogue.l_category,
        l_specie: schema.animalCategoriesCatalogue.l_specie,
        l_sex_options: schema.animalCategoriesCatalogue.l_sex_options,
        count: count(
          sql`CASE WHEN ${schema.animalLeaving.l_leaving_date} IS NULL THEN ${schema.animalAssigning.l_id_animal} END`,
        ),
      })
      .from(schema.herds)
      .innerJoin(schema.herdStarting, eq(schema.herds.l_id_herd, schema.herdStarting.l_id_herd))
      .leftJoin(schema.herdEnding, eq(schema.herds.l_id_herd, schema.herdEnding.l_id_herd))
      .leftJoin(
        schema.animalCategoriesCatalogue,
        eq(schema.herds.l_id_category, schema.animalCategoriesCatalogue.l_id_category),
      )
      .leftJoin(
        schema.animalAssigning,
        and(
          eq(schema.herds.l_id_herd, schema.animalAssigning.l_id_herd),
          activeAssignmentOn(atDate),
        ),
      )
      .leftJoin(
        schema.animalLeaving,
        and(
          eq(schema.animalAssigning.l_id_animal, schema.animalLeaving.l_id_animal),
          lte(schema.animalLeaving.l_leaving_date, atDate),
        ),
      )
      .where(
        and(
          eq(schema.herdStarting.b_id_farm, b_id_farm),
          // The herds that run on the census date
          or(isNull(schema.herdStarting.l_start), lte(schema.herdStarting.l_start, atDate)),
          or(isNull(schema.herdEnding.l_end), gt(schema.herdEnding.l_end, atDate)),
        ),
      )
      .groupBy(
        schema.herds.l_id_herd,
        schema.herds.l_herd_name,
        schema.herds.l_id_category,
        schema.animalCategoriesCatalogue.l_category,
        schema.animalCategoriesCatalogue.l_specie,
        schema.animalCategoriesCatalogue.l_sex_options,
      )

    return rows.map((r) => ({
      l_id_herd: r.l_id_herd,
      l_herd_name: r.l_herd_name,
      l_id_category: r.l_id_category,
      l_category: r.l_category,
      l_specie: r.l_specie,
      l_sex_options: r.l_sex_options,
      count: Number(r.count),
    })) as HerdCensus[]
  } catch (err) {
    throw handleError(err, "Exception for getCensusForFarm", { b_id_farm, atDate })
  }
}
