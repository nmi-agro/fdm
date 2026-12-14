import type { GoogleOptions, User } from "better-auth"
import { apiKey } from "@better-auth/api-key"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError } from "better-auth/api"
import { betterAuth } from "better-auth/minimal"
import { magicLink, organization, username } from "better-auth/plugins"
import { eq } from "drizzle-orm"
import { customAlphabet } from "nanoid"
import { generateFromEmail } from "unique-username-generator"
import type { FdmType } from "./fdm.types"
import { createMicrosoftSocialConfig, type MicrosoftCertConfig } from "./authentication-ms"
import { roles } from "./authorization"
import * as authNSchema from "./db/schema-authn"
import { handleError } from "./error"
import { autoAcceptInvitationsForNewUser } from "./invitation"
import { listFarmsOwnedOnlyByOrganization, revokeRolesOfOrganization } from "./organization"

export type BetterAuth = FdmAuth

/**
 * A rate limit: at most `max` requests per `window` seconds.
 */
export interface RateLimitRule {
  /** The length of the window in seconds. */
  window: number
  /** The number of requests allowed in one window. */
  max: number
}

/**
 * The default limit on requests to verify a magic link or sign-in code, per client IP address: 50
 * per 15 minutes. It is a backstop against guessing codes; an application that can tell failed
 * attempts from successful ones should limit those separately, and more strictly.
 */
export const DEFAULT_MAGIC_LINK_VERIFY_RATE_LIMIT: RateLimitRule = {
  window: 60 * 15,
  max: 50,
}

/**
 * Initializes and configures the authentication system for the FDM application using Better Auth.
 *
 * This function sets up the Better Auth system with a PostgreSQL database adapter and a custom schema,
 * allowing users to authenticate via social providers like Google and Microsoft, or optionally with email and password.
 * It configures additional user fields (firstname, surname, lang, farm_active), and manages session parameters
 * with a 30-day expiration and daily update. It also defines mappings from social provider profiles to user
 * formats, extracting relevant user information.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param google Optional configuration for Google authentication. If provided, users can sign up and sign in with their Google accounts.
 * @param microsoft Optional configuration for Microsoft authentication. If provided, users can sign up and sign in with their Microsoft accounts.
 * @param sendMagicLinkEmail Optional function to send magic link emails. If provided, the magic link plugin will use this function to send emails.
 * @param emailAndPassword Optional boolean indicating whether to enable email and password authentication. Defaults to false.
 * @param sendWelcomeEmail Optional function to send welcome emails. If provided, after an user is created, this function will be called to send a welcome email to them.
 * @param magicLinkVerifyRateLimit Optional limit on requests to verify a magic link or sign-in code, per client IP address: at most `max` requests per `window` seconds. Every request counts, also a successful sign-in, so set it high enough for many users on one network. Defaults to {@link DEFAULT_MAGIC_LINK_VERIFY_RATE_LIMIT}. Rate limiting is only active when `NODE_ENV` is `production`.
 * @returns The configured authentication instance.
 * @throws {Error} If required environment variables are missing or if role assignment fails.
 */
export function createFdmAuth(
  fdm: FdmType,
  google?: { clientSecret: string; clientId: string },
  microsoft?: MicrosoftCertConfig,
  sendMagicLinkEmail?: (email: string, url: string, code: string) => Promise<void>,
  emailAndPassword?: boolean,
  sendWelcomeEmail?: (user: User) => Promise<void>,
  magicLinkVerifyRateLimit: RateLimitRule = DEFAULT_MAGIC_LINK_VERIFY_RATE_LIMIT,
) {
  // Setup social auth providers
  let googleAuth: GoogleOptions | undefined
  if (google) {
    googleAuth = {
      clientId: google?.clientId,
      clientSecret: google?.clientSecret,
      mapProfileToUser: async (profile) => {
        return {
          name: profile.name,
          email: profile.email,
          // Only trust the address when Google reports it as verified
          emailVerified: profile.email_verified === true,
          image: profile.picture,
          firstname: profile.given_name,
          surname: profile.family_name,
          username: await createUsername(fdm, profile.email),
          displayUsername: createDisplayUsername(profile.given_name, profile.family_name),
        }
      },
    }
  }

  const microsoftAuth = microsoft
    ? createMicrosoftSocialConfig(microsoft, {
        splitFullName,
        createUsername: (email) => createUsername(fdm, email),
        createDisplayUsername,
      })
    : undefined

  const auth = betterAuth({
    database: drizzleAdapter(fdm, {
      provider: "pg",
      schema: authNSchema,
      schemaName: "fdm-authn",
    }),
    user: {
      additionalFields: {
        firstname: {
          type: "string",
          required: false,
          defaultValue: null,
        },
        surname: {
          type: "string",
          required: false,
          defaultValue: null,
        },
        lang: {
          type: "string",
          required: true,
          defaultValue: "nl-NL",
        },
        farm_active: {
          type: "string",
          required: false,
          defaultValue: null,
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // 1 day (every 1 day the session expiration is updated)
    },
    socialProviders: {
      google: googleAuth,
      microsoft: microsoftAuth,
    },
    rateLimit: {
      enabled: process.env.NODE_ENV === "production",
      window: 10,
      max: 100,
      storage: "database",
      customRules: {
        "/magic-link/verify": {
          window: magicLinkVerifyRateLimit.window,
          max: magicLinkVerifyRateLimit.max,
        },
      },
    },
    emailAndPassword: {
      enabled: emailAndPassword || false,
    },
    plugins: [
      apiKey({
        references: "user",
        rateLimit: {
          enabled: false,
        },
      }),
      username(),
      organization({
        schema: {
          organization: {
            additionalFields: {
              // Farm roles the organization accepts; null means all roles (see toAcceptedFarmRoles)
              acceptedFarmRoles: {
                type: "string[]",
                required: false,
                input: true,
              },
              // Farm role that is preselected when a farm invites the organization (see toDefaultFarmRole)
              defaultFarmRole: {
                type: "string",
                required: false,
                input: true,
              },
              // Whether the platform operator verified the organization, which it needs to place
              // data requests. Not accepted as input, so admins of the organization cannot set it.
              isVerified: {
                type: "boolean",
                required: false,
                defaultValue: false,
                input: false,
              },
            },
          },
        },
        organizationHooks: {
          beforeUpdateOrganization: async ({ organization }) => {
            assertValidFarmRoleSettings(organization)
            return { data: organization }
          },
          beforeDeleteOrganization: async ({ organization }) => {
            // Its members reach a farm through the organization; the farm needs another owner first
            if ((await listFarmsOwnedOnlyByOrganization(fdm, organization.id)).length > 0) {
              throw new APIError("BAD_REQUEST", {
                message:
                  "The organization is the only owner of a farm; give that farm another owner first",
              })
            }
          },
          afterDeleteOrganization: async ({ organization }) => {
            // A deleted organization keeps no access to farms or shared reports
            await revokeRolesOfOrganization(fdm, organization.id)
          },
          beforeCreateOrganization: async ({ organization }) => {
            // A new organization accepts advisor and researcher, not owner, unless it chooses otherwise.
            // Organizations created before this setting existed have null, which means all roles.
            const acceptedFarmRoles = (organization as { acceptedFarmRoles?: string[] | null })
              .acceptedFarmRoles ?? ["advisor", "researcher"]
            assertValidFarmRoleSettings({ ...organization, acceptedFarmRoles })
            return {
              data: {
                ...organization,
                acceptedFarmRoles,
                metadata: {
                  description: "",
                  ...organization.metadata,
                },
              },
            }
          },
        },
        allowUserToCreateOrganization: true,
      }),
      magicLink({
        expiresIn: 60 * 15,
        generateToken: () => generateReadSafeOTP(),
        sendMagicLink: async ({ email, url, token }, _request): Promise<void> => {
          if (sendMagicLinkEmail) {
            await sendMagicLinkEmail(email, url, token)

            // Set username if user is new
            const user = await fdm
              .select({
                id: authNSchema.user.id,
                username: authNSchema.user.username,
                email: authNSchema.user.email,
              })
              .from(authNSchema.user)
              .where(eq(authNSchema.user.email, email))
              .limit(1)

            if (user.length > 0 && !user[0].username) {
              await fdm
                .update(authNSchema.user)
                .set({
                  username: await createUsername(fdm, email),
                })
                .where(eq(authNSchema.user.id, user[0].id))
            }
          } else {
            console.warn(
              "sendMagicLinkEmail function not provided to createFdmAuth. Magic link emails will not be sent.",
            )
          }
        },
      }),
    ],
    databaseHooks: {
      user: {
        create: {
          after: async (incomingUser) => {
            // Check if username is created after signup, otherwise add an username (typically when signed up with magic link)
            const dbUsernames = await fdm
              .select({
                username: authNSchema.user.username,
              })
              .from(authNSchema.user)
              .where(eq(authNSchema.user.id, incomingUser.id))
              .limit(1)

            let username: string | null | undefined =
              dbUsernames.length > 0 ? dbUsernames[0].username : undefined

            if (!username || username.trim().length === 0) {
              username = await createUsername(fdm, incomingUser.email)
              await fdm
                .update(authNSchema.user)
                .set({
                  username: username,
                })
                .where(eq(authNSchema.user.id, incomingUser.id))
            }

            const user = {
              ...incomingUser,
              name: username,
            }

            // Auto-accept pending invitations if email is already verified (e.g. social login)
            if (user.emailVerified) {
              try {
                await autoAcceptInvitationsForNewUser(fdm, user.email, user.id)
              } catch (err) {
                console.warn("autoAcceptInvitationsForNewUser failed for user", user.id, err)
              }
            }

            if (sendWelcomeEmail) {
              try {
                await sendWelcomeEmail(user)
              } catch (err) {
                console.warn("sendWelcomeEmail failed for user", user.id, err)
              }
            }
          },
        },
        update: {
          after: async (user) => {
            // Auto-accept pending invitations when email becomes verified
            if (user.emailVerified) {
              try {
                await autoAcceptInvitationsForNewUser(fdm, user.email, user.id)
              } catch (err) {
                console.warn("autoAcceptInvitationsForNewUser failed for user", user.id, err)
              }
            }
          },
        },
      },
    },
  })

  return auth
}

export type FdmAuth = ReturnType<typeof createFdmAuth>

/**
 * Updates the profile information of a user.
 *
 * This function allows updating the first name, surname, and language preference of a user. It constructs an object
 * containing only the fields that need to be updated and then performs the update operation. Additionally, it updates
 * the display username if either the first name or surname is being updated.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param user_id - The ID of the user to update.
 * @param firstname - (Optional) The new first name of the user.
 * @param surname - (Optional) The new surname of the user.
 * @param lang - (Optional) The new language preference of the user.
 * @returns A promise that resolves when the user's profile has been updated.
 * @throws {Error} Throws an error if any database operation fails.
 *
 */
export async function updateUserProfile(
  fdm: FdmType,
  user_id: string,
  firstname?: string,
  surname?: string,
  lang?: "nl-NL",
): Promise<void> {
  try {
    return await fdm.transaction(async (tx) => {
      const updatedFields: Partial<typeof authNSchema.user.$inferInsert> = {}
      if (firstname !== undefined) {
        updatedFields.firstname = firstname
      }
      if (surname !== undefined) {
        updatedFields.surname = surname
      }
      if (lang !== undefined) {
        updatedFields.lang = lang
      }

      // Update displayUsername if firstname or surname are updated
      if (firstname !== undefined || surname !== undefined) {
        const currentUser = await tx
          .select({
            firstname: authNSchema.user.firstname,
            surname: authNSchema.user.surname,
            username: authNSchema.user.username,
          })
          .from(authNSchema.user)
          .where(eq(authNSchema.user.id, user_id))
          .limit(1)

        if (currentUser.length > 0) {
          const currentFirstname = firstname !== undefined ? firstname : currentUser[0].firstname
          const currentSurname = surname !== undefined ? surname : currentUser[0].surname
          updatedFields.displayUsername = createDisplayUsername(currentFirstname, currentSurname)

          // Build `name` from non-null parts (or set to null if none)
          const nameParts = [currentFirstname, currentSurname].filter((part) => part != null)
          updatedFields.name = nameParts.length > 0 ? nameParts.join(" ") : undefined
        }
      }

      if (Object.keys(updatedFields).length > 0) {
        await tx.update(authNSchema.user).set(updatedFields).where(eq(authNSchema.user.id, user_id))
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for updateUserProfile", {
      user_id,
      firstname,
      surname,
      lang,
    })
  }
}

/**
 * Splits a full name into first name and surname, handling various formats including "LastName, FirstName".
 *
 * @param fullName - The full name string.
 * @returns An object containing the first name and surname.
 */
export function splitFullName(fullName: string | undefined): {
  firstname: string | null
  surname: string | null
} {
  if (!fullName || fullName.trim() === "") {
    return { firstname: null, surname: null }
  }

  const trimmedName = fullName.trim()
  // Check for "LastName, FirstName" format
  if (trimmedName.includes(",")) {
    const parts = trimmedName.split(",").map((part) => part.trim())
    if (parts.length === 2) {
      return { firstname: parts[1], surname: parts[0] }
    }
  }

  const names = trimmedName.split(/\s+/) // Split by one or more spaces

  if (names.length === 1) {
    // Only one name provided
    return { firstname: names[0], surname: null }
  }

  // Multiple names provided
  const firstname = names[0]
  const surname = names.slice(-1)[0] // Get the last name
  return { firstname, surname }
}

async function createUsername(fdm: FdmType, email: string): Promise<string> {
  const digits = 3

  // Create username from email
  let username = generateFromEmail(email, digits)

  // Check if username already exists
  const existingUser = await fdm
    .select({
      username: authNSchema.user.username,
    })
    .from(authNSchema.user)
    .where(eq(authNSchema.user.username, username))
    .limit(1)

  // If username exists, append random digits until we find a unique one
  if (existingUser && existingUser.length > 0) {
    while (existingUser) {
      username = generateFromEmail(email, digits)
      const checkUser = await fdm
        .select({
          username: authNSchema.user.username,
        })
        .from(authNSchema.user)
        .where(eq(authNSchema.user.username, username))
        .limit(1)
      if (checkUser && checkUser.length === 0) break
    }
  }

  return username
}

export function createDisplayUsername(
  firstname: string | null | undefined,
  surname: string | null | undefined,
): string | null {
  // Filter out null or empty name parts and join with a space
  const nameParts = [firstname, surname].filter((part) => part?.trim())
  const name = nameParts.join(" ")

  // If no name is given return null
  if (!name || name.trim() === "") {
    return null
  }

  return name
}

const ALPHABET = "0123456789"
const generateCodeWithNanoId = customAlphabet(ALPHABET, 6)
/**
 * Generates a numeric OTP (One-Time Password).
 *
 * This function uses a digits-only character set so that mobile
 * devices consistently show a numeric keypad for entry. It produces
 * a 6-character string.
 *
 * @returns {string} A 6-digit numeric OTP.
 */
function generateReadSafeOTP(): string {
  return generateCodeWithNanoId()
}

/**
 * Rejects an organization create or update with invalid farm role settings. Without this check a
 * typo such as "Advisor" would be stored and silently mean "no roles".
 *
 * `acceptedFarmRoles` must be a list of farm roles and `defaultFarmRole` a farm role. When both are
 * in the request, the default must be one of the accepted roles. An update that only changes one
 * of them is not compared with the stored value; a default that is no longer accepted is ignored
 * when it is read (see `toDefaultFarmRole`).
 *
 * @param organization - The organization data of the request.
 * @throws {APIError} 400 when a setting holds anything other than owner, advisor and researcher, or the default is not accepted.
 */
function assertValidFarmRoleSettings(organization: object): void {
  const { acceptedFarmRoles: accepted, defaultFarmRole } = organization as {
    acceptedFarmRoles?: unknown
    defaultFarmRole?: unknown
  }
  const isRole = (value: unknown) => (roles as readonly unknown[]).includes(value)
  if (accepted !== undefined && accepted !== null) {
    if (!Array.isArray(accepted) || !accepted.every(isRole)) {
      throw new APIError("BAD_REQUEST", {
        message: "acceptedFarmRoles may only contain owner, advisor and researcher",
      })
    }
  }
  // An empty string means no default role (the auth library's text fields do not take null)
  if (defaultFarmRole === undefined || defaultFarmRole === null || defaultFarmRole === "") return
  if (!isRole(defaultFarmRole)) {
    throw new APIError("BAD_REQUEST", {
      message: "defaultFarmRole must be owner, advisor or researcher",
    })
  }
  if (Array.isArray(accepted) && !accepted.includes(defaultFarmRole)) {
    throw new APIError("BAD_REQUEST", {
      message: "defaultFarmRole must be one of the accepted farm roles",
    })
  }
}
