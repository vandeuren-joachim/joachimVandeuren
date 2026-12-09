import { ApiClient } from './api-client';

describe('ApiClient', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let api: ApiClient;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    api = new ApiClient();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends same-origin credentials and the CSRF token for writes', async () => {
    await api.post<void>('/auth/logout', {}, 'csrf-token');

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/auth/logout');
    expect(options.credentials).toBe('same-origin');
    expect(new Headers(options.headers).get('X-CSRF-Token')).toBe('csrf-token');
  });

  it('does not send a CSRF header for safe requests', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { id: '1' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    await api.get('/auth/me');

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(options.headers).has('X-CSRF-Token')).toBe(false);
  });

  it('rejects requests that are not same-origin paths', async () => {
    await expect(api.get('https://attacker.example/api')).rejects.toThrow(
      'API requests must use a same-origin path.'
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
