import { test, expect } from '@playwright/test';

// The app only reads the token's claims; the servers check the signature, and
// there are no servers here.
function fakeToken(groups) {
  const claims = {
    'cognito:username': 'tester',
    email: 'tester@example.com',
    'cognito:groups': groups,
  };
  return `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`;
}

function signIn(page, groups) {
  return page.addInitScript((token) => {
    localStorage.setItem('jp.id.token', token);
    localStorage.setItem('jp.access.token', token);
    localStorage.setItem('jp.expires.at', String(Date.now() + 3_600_000));
  }, fakeToken(groups));
}

// Collects uncaught errors and answers every request that leaves localhost.
// `answer(url, request)` returns the JSON to send, or undefined to refuse.
async function setUp(page, answer = () => undefined) {
  const problems = [];
  page.on('pageerror', (err) => problems.push(`uncaught: ${err.message}`));
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'just.jaetill.com') {
        return route.fulfill({ contentType: 'text/html', body: '<title>Sign-in page</title>' });
      }
      const json = answer(url, route.request());
      if (json === undefined) {
        problems.push(`unexpected request: ${route.request().method()} ${url.href}`);
        return route.abort();
      }
      const status = json?.status ?? 200;
      return route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(json?.body ?? json),
      });
    },
  );
  return problems;
}

const HOUSEHOLDS = [{ id: 'home', name: 'Test Kitchen' }];
const USERS = [{ email: 'friend@example.com', status: 'CONFIRMED', groups: ['game-night-users'] }];

function backend(url, request) {
  if (url.hostname.startsWith('cognito-idp.')) return { Credentials: [] };
  if (url.pathname === '/prod/invite' && request.method() === 'GET') return { users: USERS };
  if (url.pathname === '/prod/invite' && request.postDataJSON()?.action === 'households') {
    return { households: HOUSEHOLDS };
  }
  return undefined;
}

test('offers sign-in to a signed-out visitor', async ({ page }) => {
  const problems = await setUp(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('https://just.jaetill.com/oauth2/authorize?**');
  expect(new URL(page.url()).searchParams.get('client_id')).toBe('46otpmd24oi6mul3seod77b2k0');
  expect(problems).toEqual([]);
});

test('the sign-in return page reports a failure instead of hanging', async ({ page }) => {
  const problems = await setUp(page);
  await page.goto('/callback.html?error=access_denied');
  await expect(page.locator('#status')).toContainText('Sign-in failed');
  expect(problems).toEqual([]);
});

test('shows a member only the apps they have, and no admin tools', async ({ page }) => {
  const problems = await setUp(page, backend);
  await signIn(page, ['meal-planner-users']);
  await page.goto('/');

  await expect(page.getByRole('link', { name: /Meal Planner/ })).toHaveAttribute(
    'href',
    'https://meals.jaetill.com',
  );
  await expect(page.getByRole('link', { name: /Game Night/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Invite a user' })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('gives an admin the invite form and the user table', async ({ page }) => {
  const problems = await setUp(page, backend);
  await signIn(page, ['admins', 'meal-planner-users']);
  await page.goto('/');

  await expect(page.locator('#admin-users-table')).toContainText('friend@example.com');

  // Joining a household is no use without the app, so ticking one grants both.
  await page.getByLabel(/Add to my household \(Test Kitchen\)/).check();
  await expect(page.locator('#invite-form').getByLabel('Meal Planner')).toBeChecked();
  expect(problems).toEqual([]);
});
