export const legacyExportServiceClient = {
  request: fetch,
}

export function authorized(init: RequestInit) {
  if (typeof init === "object") {
    return {
      ...init,
      headers: {
        Authorization: `Bearer ${process.env.LEGACY_SERVICE_ID_TOKEN}`,
        ...init.headers,
      },
    }
  }
}
