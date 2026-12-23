import type * as schema from "./db/schema"

export type AnimalCategoryCatalogue = schema.animalCategoriesCatalogueTypeSelect

export interface Animal {
  l_id_animal: schema.animalsTypeSelect["l_id_animal"]
  l_id_eartag: schema.animalsTypeSelect["l_id_eartag"]
  l_id_worknumber: schema.animalsTypeSelect["l_id_worknumber"]
  l_specie: schema.animalsTypeSelect["l_specie"]
  l_breed: schema.animalsTypeSelect["l_breed"]
  l_coatcolor: schema.animalsTypeSelect["l_coatcolor"]
  l_birth_date: schema.animalsTypeSelect["l_birth_date"]
  l_sex: schema.animalsTypeSelect["l_sex"]
  /** Life number of the mother, normalized like `l_id_eartag`; the mother need not be on the farm. */
  l_id_eartag_mother: schema.animalsTypeSelect["l_id_eartag_mother"]
  b_id_farm: schema.animalArrivingTypeSelect["b_id_farm"]
  l_arriving_method: schema.animalArrivingTypeSelect["l_arriving_method"]
  l_arriving_date: schema.animalArrivingTypeSelect["l_arriving_date"]
  l_leaving_date: schema.animalLeavingTypeSelect["l_leaving_date"] | null
  l_leaving_method: schema.animalLeavingTypeSelect["l_leaving_method"] | null
  l_id_herd: schema.animalAssigningTypeSelect["l_id_herd"] | null
  l_id_category: schema.herdsTypeSelect["l_id_category"] | null
  l_category: schema.animalCategoriesCatalogueTypeSelect["l_category"] | null
  l_sex_options: schema.animalCategoriesCatalogueTypeSelect["l_sex_options"] | null
  created: schema.animalsTypeSelect["created"]
  updated: schema.animalsTypeSelect["updated"]
}

export interface HerdCensus {
  l_id_herd: schema.herdsTypeSelect["l_id_herd"]
  l_herd_name: schema.herdsTypeSelect["l_herd_name"]
  l_id_category: schema.herdsTypeSelect["l_id_category"]
  l_category: schema.animalCategoriesCatalogueTypeSelect["l_category"] | null
  l_specie: schema.animalCategoriesCatalogueTypeSelect["l_specie"] | null
  l_sex_options: schema.animalCategoriesCatalogueTypeSelect["l_sex_options"] | null
  count: number
}

export interface AnimalAssignmentHistory {
  l_id_herd: schema.animalAssigningTypeSelect["l_id_herd"]
  l_herd_name: schema.herdsTypeSelect["l_herd_name"]
  l_id_category: schema.herdsTypeSelect["l_id_category"]
  l_category: schema.animalCategoriesCatalogueTypeSelect["l_category"] | null
  l_specie: schema.animalCategoriesCatalogueTypeSelect["l_specie"] | null
  l_sex_options: schema.animalCategoriesCatalogueTypeSelect["l_sex_options"] | null
  l_assigning_start: schema.animalAssigningTypeSelect["l_assigning_start"]
  l_assigning_end: schema.animalAssigningTypeSelect["l_assigning_end"]
}

/**
 * A period in which an animal was in a herd of a farm, with what a calculation needs to weigh the
 * animal: the herd's category and the animal's birth date.
 */
export interface AnimalAssignmentOfFarm {
  l_id_animal: schema.animalsTypeSelect["l_id_animal"]
  l_id_herd: schema.animalAssigningTypeSelect["l_id_herd"]
  l_id_category: schema.herdsTypeSelect["l_id_category"]
  /** Birth date of the animal; `null` for animals counted without an ear tag. */
  l_birth_date: schema.animalsTypeSelect["l_birth_date"]
  l_assigning_start: schema.animalAssigningTypeSelect["l_assigning_start"]
  /**
   * End of the assignment, or the animal's departure from the farm when that comes earlier;
   * `null` while the animal is still in the herd.
   */
  l_assigning_end: schema.animalAssigningTypeSelect["l_assigning_end"]
}
