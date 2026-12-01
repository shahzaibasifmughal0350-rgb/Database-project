/* ==========================================================================
   api.js - the ONLY file that talks to the Flask backend (using fetch).
   Every other file calls api("/api/...") so URLs and error handling live in one place.
   ========================================================================== */

/** Error thrown for every failed request. `details` maps field names to messages. */
export class ApiError extends Error {
  constructor(message, status = 0, details = {}) {
    super(message);
    this.status = status;
    this.details = details || {};
  }
}

/** Build "/api/x?a=1&b=2" and skip empty values. */
function buildUrl(path, params) {
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, value);
  });
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * Call the API and return the parsed JSON.
 *   api("/api/patients", { params: { page: 2 } })
 *   api("/api/patients", { method: "POST", body: { name: "Ada" } })
 */
export async function api(path, { method = "GET", body, params } = {}) {
  let response;
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    // fetch itself failed: server is stopped or the network is down
    throw new ApiError("Cannot reach the server. Check that it is running and try again.");
  }
  let data = null;
  try { data = await response.json(); } catch (error) { /* response had no JSON body */ }
  if (!response.ok) {
    throw new ApiError((data && data.error) || `Request failed (${response.status}).`, response.status, data && data.details);
  }
  return data;
}

/** Download a file produced by the server (used for CSV export). Returns the file name. */
export async function downloadFile(path, params, fallbackName = "download.csv") {
  let response;
  try {
    response = await fetch(buildUrl(path, params));
  } catch (error) {
    throw new ApiError("Cannot reach the server. Check that it is running and try again.");
  }
  if (!response.ok) throw new ApiError(`Export failed (${response.status}).`, response.status);
  const blob = await response.blob();
  const header = response.headers.get("Content-Disposition") || "";
  const match = header.match(/filename="?([^";]+)"?/);
  const name = match ? match[1] : fallbackName;
  saveBlob(blob, name);
  return name;
}

/** Trigger a browser download for data we built ourselves in JavaScript. */
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
