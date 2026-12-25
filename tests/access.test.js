import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { APPS, grantableApps } from '../src/js/apps.js';

// lambda/ is CommonJS; load it the way the Lambda runtime does.
const require = createRequire(import.meta.url);
const { APP_TO_GROUP, OPEN_APP_LABELS, diffAppGroups } = require(
  resolve(process.cwd(), 'lambda/lib/access.js'),
);

describe('diffAppGroups', () => {
  it('adds missing app groups and removes unchecked ones', () => {
    const r = diffAppGroups(
      ['meal-planner-users', 'splendor-users'],
      ['meal-planner', 'game-night'],
    );
    expect(r.add).toEqual(['game-night-users']);
    expect(r.remove).toEqual(['splendor-users']);
    expect(r.unknown).toEqual([]);
  });

  it('never removes admins or other non-app groups', () => {
    const r = diffAppGroups(['admins', 'meal-planner-users', 'some-other-group'], []);
    expect(r.remove).toEqual(['meal-planner-users']);
    expect(r.add).toEqual([]);
  });

  it('is a no-op when access already matches', () => {
    const r = diffAppGroups(['game-night-users'], ['game-night']);
    expect(r).toEqual({ add: [], remove: [], unknown: [] });
  });

  it('flags unknown app ids', () => {
    expect(diffAppGroups([], ['nope', 'draft']).unknown).toEqual(['nope', 'draft']);
  });

  it('grants Splendor through its own group', () => {
    expect(diffAppGroups(['game-night-users'], ['game-night', 'splendor']).add).toEqual([
      'splendor-users',
    ]);
  });

  it('rejects prototype keys instead of treating them as apps', () => {
    const r = diffAppGroups([], ['__proto__', 'constructor', 'toString']);
    expect(r.unknown).toEqual(['__proto__', 'constructor', 'toString']);
    expect(r.add).toEqual([]);
  });
});

describe('lambda access map stays in step with the launcher catalog', () => {
  it('every grantable app maps to the group its tile requires', () => {
    for (const [id, group] of Object.entries(APP_TO_GROUP)) {
      const app = APPS.find((a) => a.id === id);
      expect(app, `${id} missing from src/js/apps.js`).toBeDefined();
      expect(app.groups).toContain(group);
    }
  });

  it('the apps admins can grant in the UI are exactly the ones the Lambda accepts', () => {
    const ui = Object.fromEntries(grantableApps().map((a) => [a.id, a.group]));
    expect(ui).toEqual(APP_TO_GROUP);
  });

  it('every open (groups: []) app is named in invite emails', () => {
    const open = APPS.filter((a) => !a.hidden && a.groups.length === 0).map((a) => a.name);
    expect([...OPEN_APP_LABELS].sort()).toEqual(open.sort());
  });
});

describe('invite.js create flow', () => {
  const SOURCE = readFileSync(resolve(process.cwd(), 'lambda/invite.js'), 'utf8');
  it('allows an empty invite only while some app is open to every account', () => {
    expect(SOURCE).toMatch(/apps\.length === 0 && OPEN_APP_LABELS\.length === 0/);
  });
  it('builds every ListUsers email filter through the escaping helper', () => {
    expect(SOURCE).not.toMatch(/Filter: `email = /);
    expect(SOURCE.match(/Filter: emailFilter\(email\)/g)?.length).toBe(4);
  });
  it('routes the set-groups action', () => {
    expect(SOURCE).toMatch(/action === 'set-groups'\) return await handleSetGroups\(body\)/);
  });
});

describe('Edit access editor (src/js/main.js)', () => {
  const MAIN = readFileSync(resolve(process.cwd(), 'src/js/main.js'), 'utf8');
  it("reads a user's groups from the loaded list, not an HTML attribute", () => {
    // Regression: groups were once JSON-encoded into data-groups, but escape()
    // leaves quotes alone, so the attribute broke, every box started unticked,
    // and Save would have stripped the user's apps.
    expect(MAIN).not.toMatch(/data-groups/);
    expect(MAIN).toMatch(/adminUsersByEmail\.get\(email\)/);
  });
});
