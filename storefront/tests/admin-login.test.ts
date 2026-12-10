import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiUnavailableError } from '../src/lib/api';
import { apiAdminLogin } from '../src/lib/admin/login';

vi.mock('../src/lib/store-api', () => ({ clientIpForApi: async () => '127.0.0.1' }));
vi.mock('../src/lib/admin/api', () => ({
  cookieValue: (cookies: string[], name: string) => cookies.find((cookie) => cookie.startsWith(`${name}=`))?.split(';')[0].slice(name.length + 1) ?? null,
  fetchCsrf: vi.fn(async () => ({ cookie: 'csrf-cookie', token: 'csrf-token', headerName: 'X-CSRF-TOKEN' })),
}));

describe('admin login permission lookup', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('surfaces an API outage after successful credentials instead of ending the new session', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: { username: 'owner', roles: ['Admin'] } }), {
        status: 200,
        headers: { 'set-cookie': 'shop_auth=auth-cookie; Path=/; HttpOnly' },
      }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('API_BASE_URL', 'http://api.internal');

    await expect(apiAdminLogin('owner', 'secret')).rejects.toBeInstanceOf(ApiUnavailableError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('surfaces network errors from the permission lookup', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: { username: 'owner', roles: ['Admin'] } }), {
        status: 200,
        headers: { 'set-cookie': 'shop_auth=auth-cookie; Path=/; HttpOnly' },
      }))
      .mockRejectedValueOnce(new TypeError('fetch failed'));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('API_BASE_URL', 'http://api.internal');

    await expect(apiAdminLogin('owner', 'secret')).rejects.toBeInstanceOf(ApiUnavailableError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
