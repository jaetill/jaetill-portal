'use strict';

/**
 * Meal Planner households, reached through Meal Planner's own API with the
 * admin's token. That way Meal Planner decides what the admin may do, and this
 * Lambda needs no access to its data. The token works there because both APIs
 * authorize against the same Cognito user pool.
 */

const MEALS_API =
  process.env.MEALS_API || 'https://e2h43o5aje.execute-api.us-east-2.amazonaws.com/prod';

async function callGroups(authorization, options = {}) {
  const res = await fetch(`${MEALS_API}/groups`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: String(authorization || '').replace(/^Bearer\s+/i, ''),
    },
    // The Lambda itself is stopped after 10 s, and the invite email goes out after this.
    signal: AbortSignal.timeout(4000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.message || `Meal Planner HTTP ${res.status}`);
  return data;
}

/** Households the admin belongs to: [{ id, name }]. */
async function listHouseholds(authorization) {
  const { groups = [] } = await callGroups(authorization);
  return groups.map((g) => ({ id: g.groupId, name: g.name }));
}

/** Puts a user straight into a household; returns the household's name. */
async function addToHousehold(authorization, { householdId, username, email }) {
  const { group } = await callGroups(authorization, {
    method: 'POST',
    body: JSON.stringify({ action: 'addMember', groupId: householdId, userId: username, email }),
  });
  return group.name;
}

module.exports = { listHouseholds, addToHousehold };
