// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addToHousehold, listHouseholds } from '../lambda/lib/household.js';

const reply = (status, body) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: status < 400, status, json: async () => body })),
  );

afterEach(() => vi.unstubAllGlobals());

describe('household', () => {
  it("lists the admin's households using the admin's own token", async () => {
    reply(200, { groups: [{ groupId: 'g1', name: 'My Kitchen', role: 'owner' }] });
    expect(await listHouseholds('Bearer tok')).toEqual([{ id: 'g1', name: 'My Kitchen' }]);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/\/groups$/);
    expect(options.headers.Authorization).toBe('tok');
  });

  it('asks Meal Planner to add the invited account', async () => {
    reply(200, { group: { groupId: 'g1', name: 'My Kitchen' } });
    const who = { householdId: 'g1', username: 'u1', email: 'a@example.com' };
    expect(await addToHousehold('Bearer tok', who)).toBe('My Kitchen');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      action: 'addMember',
      groupId: 'g1',
      userId: 'u1',
      email: 'a@example.com',
    });
  });

  it('fails when Meal Planner refuses', async () => {
    reply(403, { error: 'Not a member of this household' });
    await expect(addToHousehold('tok', {})).rejects.toThrow('Not a member of this household');
  });
});
