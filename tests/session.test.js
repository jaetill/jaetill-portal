import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureSession, getFreshAccessToken, getFreshIdToken, getIdToken } from '../src/js/auth.js';

const HOUR = 3_600_000;

function seed({ expiresIn, refreshToken = 'refresh-1' }) {
  localStorage.setItem('jp.id.token', 'old-id');
  localStorage.setItem('jp.expires.at', String(Date.now() + expiresIn));
  if (refreshToken) localStorage.setItem('jp.refresh.token', refreshToken);
}

function respond(status, body = {}) {
  const fetchMock = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('ensureSession', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('uses a live token without calling Cognito', async () => {
    const fetchMock = respond(200);
    seed({ expiresIn: HOUR });
    expect(await ensureSession()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('renews an expired session instead of requiring login', async () => {
    const fetchMock = respond(200, { id_token: 'new-id', expires_in: 3600 });
    seed({ expiresIn: -HOUR });
    expect(await ensureSession()).toBe(true);
    expect(getIdToken()).toBe('new-id');
    expect(localStorage.getItem('jp.refresh.token')).toBe('refresh-1');
    expect(fetchMock.mock.calls[0][1].body.get('grant_type')).toBe('refresh_token');
  });

  it('shares one refresh between concurrent callers', async () => {
    const fetchMock = respond(200, { id_token: 'new-id', expires_in: 3600 });
    seed({ expiresIn: -HOUR });
    expect(await Promise.all([ensureSession(), ensureSession()])).toEqual([true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('needs login when there is no refresh token', async () => {
    const fetchMock = respond(200);
    seed({ expiresIn: -HOUR, refreshToken: null });
    expect(await ensureSession()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('clears tokens when Cognito rejects the refresh token', async () => {
    respond(400);
    seed({ expiresIn: -HOUR });
    expect(await ensureSession()).toBe(false);
    expect(localStorage.getItem('jp.refresh.token')).toBeNull();
  });

  it('keeps the refresh token through a server error', async () => {
    respond(503);
    seed({ expiresIn: -HOUR });
    expect(await ensureSession()).toBe(false);
    expect(localStorage.getItem('jp.refresh.token')).toBe('refresh-1');
  });
});

describe('tokens for API calls', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('renews a session that expired while the page was open', async () => {
    const fetchMock = respond(200, {
      id_token: 'new-id',
      access_token: 'new-access',
      expires_in: 3600,
    });
    seed({ expiresIn: -HOUR });
    expect(await getFreshIdToken()).toBe('new-id');
    expect(await getFreshAccessToken()).toBe('new-access');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('says to reload when the session cannot be renewed', async () => {
    respond(400);
    seed({ expiresIn: -HOUR });
    await expect(getFreshIdToken()).rejects.toThrow('Reload the page to sign in again');
  });
});
