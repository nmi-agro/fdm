import { customAlphabet } from "nanoid"

const customAlphabetSet = "6789BCDFGHJKLMNPQRTWbcdfghjkmnpqrtwza" // No lookalikes and safe
const idSize = 16 // Number of characters in ID

/** Creates a new ID for a record: 16 characters without lookalikes, e.g. `"BcdF7gh9kmnPqRtw"`. */
export const createId = customAlphabet(customAlphabetSet, idSize)
