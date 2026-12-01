import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepaliveFetch, readUrlAuthError, toCloudError } from './supabaseClient';
import { cloudConfigured, parseProviders } from './index';

describe('toCloudError', () => {
  it('turns a dead network into status 0, so the screen can say "offline"', () => {
    for (const e of [{ message: 'Failed to fetch' }, { name: 'AuthRetryableFetchError', message: 'x' }, { status: 0, message: 'x' }, { message: 'NetworkError when attempting to fetch resource.' }, { message: 'Load failed' }]) {
      const err = toCloudError(e);
      expect(err.status).toBe(0);
      expect(err.message).toMatch(/offline/i);
    }
  });

  it('keeps the message, status and code of a real error', () => {
    const err = toCloudError({ message: 'Email rate limit exceeded', status: 429, code: 'over_email_send_rate_limit' });
    expect(err).toMatchObject({ status: 429, message: 'Email rate limit exceeded', code: 'over_email_send_rate_limit' });
  });

  it('copes with nothing at all', () => {
    expect(toCloudError(null).message).toBe('Something went wrong.');
  });
});

describe('readUrlAuthError', () => {
  it('reads the error from a failed sign-in redirect, in the hash or the query', () => {
    expect(readUrlAuthError('#error=access_denied&error_description=Email+link+is+invalid+or+has+expired')).toBe('Email link is invalid or has expired');
    expect(readUrlAuthError('', '?error=server_error')).toBe('server_error');
  });

  it('returns null for an ordinary page load', () => {
    expect(readUrlAuthError('', '')).toBeNull();
    expect(readUrlAuthError('#access_token=abc', '?x=1')).toBeNull();
  });
});

describe('keepaliveFetch', () => {
  it('asks for keepalive only when wanted', async () => {
    const base = vi.fn(async () => new Response('ok'));
    let want = false;
    const f = keepaliveFetch(() => want, base as unknown as typeof fetch);
    await f('https://x');
    expect(base).toHaveBeenLastCalledWith('https://x', undefined);
    want = true;
    await f('https://x', { method: 'POST' });
    expect(base).toHaveBeenLastCalledWith('https://x', { method: 'POST', keepalive: true });
  });

  it('falls back to a normal request when keepalive is not possible (a body too big for it)', async () => {
    const base = vi.fn(async (_url: unknown, init?: RequestInit) => {
      if (init?.keepalive) throw new TypeError('too large');
      return new Response('ok');
    });
    const f = keepaliveFetch(() => true, base as unknown as typeof fetch);
    const res = await f('https://x', { method: 'POST' });
    expect(await res.text()).toBe('ok');
    expect(base).toHaveBeenCalledTimes(2);
  });
});

describe('cloud configuration', () => {
  it('lists only the providers that exist, once each', () => {
    expect(parseProviders('apple, GOOGLE ,facebook,apple')).toEqual(['apple', 'google']);
    expect(parseProviders('')).toEqual([]);
    expect(parseProviders(undefined)).toEqual([]);
  });

  // These set their own environment, so the result never depends on whether the machine running the tests has a .env.local.
  afterEach(() => vi.unstubAllEnvs());

  it('is off in a build without Supabase settings, so the game just saves on the device', () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    expect(cloudConfigured()).toBe(false);
  });

  it('needs both the URL and the key', () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    expect(cloudConfigured()).toBe(false);
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'key');
    expect(cloudConfigured()).toBe(false);
  });

  it('is on when both are set', () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'key');
    expect(cloudConfigured()).toBe(true);
  });
});
