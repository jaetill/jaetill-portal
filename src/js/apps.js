// Static app catalog. To add an app, add an entry here — no infra change required.
//
// `groups`: the Cognito groups that may see the tile. Empty = open to every
// signed-in user. `appsForUser()` filters on the user's
// `cognito:groups` claim. Apps gated on an app group (not `admins`) are the ones
// an admin can grant in the portal; they must also be listed in
// lambda/lib/access.js (a test enforces that).
//
// `hidden: true` removes the app from the launcher entirely, regardless of groups.
// Use for apps that should not be advertised in the public launcher.

export const APPS = [
  {
    id: 'meal-planner',
    name: 'Meal Planner',
    description: 'Weekly meals, grocery lists, Kroger pricing.',
    url: 'https://meals.jaetill.com',
    icon: '🥗',
    accent: 'from-green-50 to-emerald-100',
    groups: ['meal-planner-users'],
  },
  {
    id: 'game-night',
    name: 'Game Night',
    description: 'Plan game nights with friends.',
    url: 'https://gamenights.jaetill.com',
    icon: '🎲',
    accent: 'from-purple-50 to-violet-100',
    groups: ['game-night-users'],
  },
  {
    id: 'carto',
    name: 'Carto',
    description: 'Penetration-testing engagement maps.',
    url: 'https://carto.jaetill.com',
    icon: '🗺️',
    accent: 'from-blue-50 to-cyan-100',
    groups: ['carto-users'],
    // No `hidden` — only users in carto-users (currently just jaetill) see this tile.
  },
  {
    id: 'draft',
    name: 'Draft Assistant',
    description: 'Live fantasy football draft guidance.',
    url: 'https://draft.jaetill.com',
    icon: '🏈',
    accent: 'from-amber-50 to-orange-100',
    groups: ['admins'],
    // Personal tool. The site itself is unauthenticated (Sleeper data is
    // public), but the tile is only surfaced to admins — same spirit as carto:
    // not advertised in the general launcher.
  },
  {
    id: 'splendor',
    name: 'Agalma',
    description: 'Gems for the gods — play friends or Easy / Medium / Hard bots.',
    url: 'https://agalma.jaetill.com',
    icon: '💎',
    accent: 'from-rose-50 to-pink-100',
    groups: ['splendor-users'],
    // Granted per person, not open to every account: a fan game derived from a
    // commercial one, shared with family and friends only. Renamed from Splendor;
    // the id and the splendor-users group keep the old name (internal only). Note the site itself
    // (agalma.jaetill.com) has no login, so this hides the tile, it doesn't
    // block someone who has the URL.
  },
];

export function appsForUser(claims) {
  const userGroups = (claims && claims['cognito:groups']) || [];
  return APPS.filter(
    (app) =>
      !app.hidden && (app.groups.length === 0 || app.groups.some((g) => userGroups.includes(g))),
  );
}

/** Apps an admin grants per user: gated on a single app group (not `admins`). */
export function grantableApps() {
  return APPS.filter((a) => a.groups.length > 0 && !a.groups.includes('admins')).map((a) => ({
    id: a.id,
    name: a.name,
    group: a.groups[0],
  }));
}
