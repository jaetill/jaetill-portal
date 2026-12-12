/**
 * App ↔ Cognito group mapping for the portal's admin flows.
 *
 * Pure and dependency-free so it can be unit tested without the AWS SDK (same
 * reason as emails.js). Keep in step with `src/js/apps.js`:
 *   - every app with a non-empty `groups` list that admins grant belongs in
 *     APP_TO_GROUP;
 *   - every app with `groups: []` (open to any signed-in user) belongs in
 *     OPEN_APP_LABELS, so invite emails mention it.
 */

const APP_TO_GROUP = {
  'meal-planner': 'meal-planner-users',
  'game-night': 'game-night-users',
  carto: 'carto-users',
  splendor: 'splendor-users',
};

// Human-readable names for the invite email, so the invitee is told what they
// were actually granted rather than a bare list of slugs.
const APP_LABEL = {
  'meal-planner': 'Meal Planner',
  'game-night': 'Game Night',
  carto: 'Carto',
  splendor: 'Splendor',
};

// Apps every account can use, with no group needed (none today).
const OPEN_APP_LABELS = [];

const MANAGED_GROUPS = new Set(Object.values(APP_TO_GROUP));

/**
 * Work out the group changes that make a user's app access match `apps`.
 * Only app groups are touched: `admins` and any other group are never added
 * or removed here, so an access edit can't lock an admin out of the portal.
 *
 * @param {string[]} currentGroups Groups the user is in now
 * @param {string[]} apps          App ids they should have (APP_TO_GROUP keys)
 * @returns {{ add: string[], remove: string[], unknown: string[] }}
 */
function diffAppGroups(currentGroups, apps) {
  // Own-property check: a plain lookup would accept '__proto__', 'constructor', etc.
  const known = (a) => typeof a === 'string' && Object.hasOwn(APP_TO_GROUP, a);
  const unknown = apps.filter((a) => !known(a));
  const desired = new Set(apps.filter(known).map((a) => APP_TO_GROUP[a]));
  const current = new Set(currentGroups);
  const add = [...desired].filter((g) => !current.has(g));
  const remove = [...current].filter((g) => MANAGED_GROUPS.has(g) && !desired.has(g));
  return { add, remove, unknown };
}

module.exports = { APP_TO_GROUP, APP_LABEL, OPEN_APP_LABELS, diffAppGroups };
