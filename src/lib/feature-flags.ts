export const apiOrigin: string | null = __API_ORIGIN__;

export const sameOriginApi = apiOrigin === "";

export const askEnabled = apiOrigin !== null && import.meta.env.PUBLIC_ASK_ENABLED === "true";

export const liveCursors = import.meta.env.PUBLIC_LIVE_CURSORS === "true";

export const privacyMode = import.meta.env.PUBLIC_PRIVACY_MODE === "true";
