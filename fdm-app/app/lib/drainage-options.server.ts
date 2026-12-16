import { fdmSchema, hasLevelControl } from "@nmi-agro/fdm-core"
import {
  DRAINAGE_TYPE_DESCRIPTIONS,
  type DrainageOptions,
} from "~/components/blocks/drainage/format"

/**
 * The coded values of the drainage form with their Dutch labels, for a loader to pass to the
 * drainage dialogs.
 *
 * @returns The types, envelopes and layouts of a drainage.
 */
export function getDrainageOptions(): DrainageOptions {
  return {
    types: fdmSchema.drainageTypeOptions.map((option) => ({
      ...option,
      description: DRAINAGE_TYPE_DESCRIPTIONS[option.value] ?? "",
      levelControl: hasLevelControl(option.value),
    })),
    envelopes: [...fdmSchema.drainageEnvelopeOptions],
    layouts: [...fdmSchema.drainageLayoutOptions],
  }
}
