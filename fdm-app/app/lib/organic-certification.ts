/** The dates of an organic certificate that decide which one is current. */
type CertificateDates = {
  b_organic_issued?: Date | string | null
  b_organic_expires?: Date | string | null
}

/**
 * Picks the organic certificate to show for a farm: the one that is valid now; without one, the
 * one that runs longest (an upcoming one, or the last that expired). A certificate without an
 * expiry date is open-ended.
 *
 * @param certificates - The certificates of the farm, in any order.
 * @param now - The moment to compare with; defaults to now.
 * @returns The certificate to show, or `undefined` when there is none.
 */
export function pickCurrentOrganicCertification<T extends CertificateDates>(
  certificates: readonly T[],
  now: Date = new Date(),
): T | undefined {
  const expiresAt = (expires: Date | string | null | undefined) =>
    expires ? new Date(expires).getTime() : Number.POSITIVE_INFINITY
  const isValidNow = (certificate: T) =>
    (!certificate.b_organic_issued || new Date(certificate.b_organic_issued) <= now) &&
    expiresAt(certificate.b_organic_expires) >= now.getTime()
  return (
    certificates.find(isValidNow) ??
    certificates
      .slice()
      .sort((a, b) => expiresAt(b.b_organic_expires) - expiresAt(a.b_organic_expires))[0]
  )
}
