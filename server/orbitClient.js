// Server-side client for the Orbit backend's ban endpoints. ADMIN_API_KEY never leaves the server.

// Longer than the report client: a ban or unban waits for the notice email to be sent.
const TIMEOUT_MS = 20_000;
const OBJECT_ID = /^[a-f0-9]{24}$/i;
// Statuses whose message is written by the backend for the admin to read.
const PASSED_THROUGH = [400, 404, 409];

export class OrbitError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(path, body) {
  const base = (process.env.ORBIT_API_URL || '').replace(/\/+$/, '');
  const key = process.env.ADMIN_API_KEY;
  // No default URL: an admin action must not reach production because a variable was missed.
  if (!base || !key) throw new OrbitError(500, 'Bans are not configured on the server.');

  let res;
  let data;
  try {
    res = await fetch(`${base}/api/internal/admin${path}`, {
      redirect: 'error',
      cache: 'no-store',
      method: body ? 'POST' : 'GET',
      headers: {
        'x-admin-api-key': key,
        accept: 'application/json',
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await res.json().catch(() => null);
  } catch (err) {
    if (err?.name === 'TimeoutError') {
      throw new OrbitError(504, 'Orbit API timed out. Refresh to check whether the change was made.');
    }
    throw new OrbitError(502, 'Orbit API is unreachable.');
  }

  if (res.ok && data) return data;
  // Anything else, including a rejected service key, must not reach the browser as a 401,
  // which would sign the admin out.
  if (PASSED_THROUGH.includes(res.status) && data?.detail) {
    throw new OrbitError(res.status, data.detail);
  }
  throw new OrbitError(502, 'Orbit API rejected the request.');
}

/** The id becomes part of the upstream path, so nothing else is allowed through. */
async function idRequest(resource, id, action, body) {
  if (!OBJECT_ID.test(id)) throw new OrbitError(404, 'Not found.');
  return request(`/${resource}/${id}${action}`, body);
}

/** Read a user's ban status and history, or apply a ban when `body` is given. */
export const userBan = (userId, body) => idRequest('users', userId, '/ban', body);

export const userUnban = (userId, body) => idRequest('users', userId, '/unban', body);

/** Whether a chat message still shows in chat. */
export const messageStatus = (messageId) => idRequest('messages', messageId, '');

/** Delete a reported chat message for everyone in the chat. */
export const messageDelete = (messageId, body) => idRequest('messages', messageId, '/delete', body);

/** Whether a catchup is live or deleted. */
export const eventStatus = (eventId) => idRequest('events', eventId, '');

/** Delete a catchup for everyone. */
export const eventDelete = (eventId, body) => idRequest('events', eventId, '/delete', body);

/** Undo an admin's deletion of a catchup. */
export const eventRestore = (eventId, body) => idRequest('events', eventId, '/restore', body);

/** Undo an admin's deletion of a chat message. */
export const messageRestore = (messageId, body) => idRequest('messages', messageId, '/restore', body);

export const bannedUsers = (page) => request(`/bans?page=${encodeURIComponent(page)}`);
