const MAP_TILES_PATH = "/api/map_tiles";
const TOKEN_HEADER = "X-Map-Tiles-Token";
// Core rotates every 30 minutes and keeps two tokens live.
const TOKEN_REFRESH_MS = 20 * 60 * 1000;

let token;
let instanceUrl;
let acquiring;
let refreshing;
let refreshInterval;
let activeConnection;
let watchedConnection;

const instanceOrigin = () => (instanceUrl ?? location.origin).replace(/\/+$/, "");

const fetchToken = async (connection) => {
  const result = await connection.sendMessagePromise({
    type: "map_tiles/access_token",
  });
  if (result?.token) {
    token = result.token;
  }
};

const handleReady = () => {
  if (!activeConnection) {
    return;
  }
  fetchToken(activeConnection)
    .then(() => scheduleRefresh(activeConnection))
    .catch(() => {});
};

const scheduleRefresh = (connection) => {
  if (token && !refreshInterval) {
    refreshInterval = setInterval(() => {
      if (activeConnection) {
        fetchToken(activeConnection).catch(() => {});
      }
    }, TOKEN_REFRESH_MS);
  }
  if (watchedConnection !== connection && typeof connection.addEventListener === "function") {
    watchedConnection?.removeEventListener?.("ready", handleReady);
    watchedConnection = connection;
    connection.addEventListener("ready", handleReady);
  }
};

/**
 * Acquire (and keep refreshed) Home Assistant's `map_tiles` proxy access token.
 * Safe no-op on HA versions without `map_tiles/access_token`.
 * @param {object|null|undefined} hass
 * @returns {Promise<string|undefined>}
 */
export async function ensureMapTilesToken(hass) {
  const connection = hass?.connection;
  if (typeof connection?.sendMessagePromise !== "function") {
    return undefined;
  }

  activeConnection = connection;
  instanceUrl = connection.options?.auth?.data?.hassUrl;

  if (!token) {
    acquiring ??= fetchToken(connection)
      .catch(() => {})
      .finally(() => {
        acquiring = undefined;
      });
    await acquiring;
  }

  if (token) {
    scheduleRefresh(connection);
  }
  return token;
}

/**
 * Force a token refresh (e.g. after a 403 from `/api/map_tiles/`).
 * @returns {Promise<void>}
 */
export function refreshMapTilesToken() {
  if (!activeConnection) {
    return Promise.resolve();
  }
  refreshing ??= fetchToken(activeConnection)
    .catch(() => {})
    .finally(() => {
      refreshing = undefined;
    });
  return refreshing;
}

/**
 * MapLibre `transformRequest` helper: resolves root-relative URLs against the
 * HA instance origin (so blob workers receive absolute URLs) and attaches the
 * `X-Map-Tiles-Token` header (or `?token=` cross-origin) for `/api/map_tiles/`.
 * @param {string} url
 * @returns {{ url: string, headers?: Record<string, string> }}
 */
export function withMapTilesToken(url) {
  let parsed;
  try {
    parsed = new URL(url, instanceOrigin());
  } catch {
    return { url };
  }

  const haOrigin = instanceOrigin();
  const isHaOrigin = parsed.origin === haOrigin || parsed.origin === location.origin;
  if (!isHaOrigin || !parsed.pathname.startsWith(`${MAP_TILES_PATH}/`)) {
    return { url: typeof url === "string" && url.startsWith("/") ? parsed.href : url };
  }

  const onInstance = new URL(`${haOrigin}${parsed.pathname}${parsed.search}`);
  if (!token) {
    return { url: onInstance.href };
  }

  if (onInstance.origin === location.origin) {
    return { url: onInstance.href, headers: { [TOKEN_HEADER]: token } };
  }

  onInstance.searchParams.set("token", token);
  return { url: onInstance.href };
}

/**
 * Reset module-level token cache and timers (for unit tests).
 */
export function resetMapTilesTokenCache() {
  clearInterval(refreshInterval);
  watchedConnection?.removeEventListener?.("ready", handleReady);
  token = undefined;
  instanceUrl = undefined;
  acquiring = undefined;
  refreshing = undefined;
  refreshInterval = undefined;
  activeConnection = undefined;
  watchedConnection = undefined;
}
