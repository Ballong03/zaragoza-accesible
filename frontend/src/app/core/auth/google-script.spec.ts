import type { GoogleAccountsId } from './google-script';

// Se importa de nuevo en cada prueba: el módulo guarda la carga en curso.
const load = async () => (await import('./google-script')).loadGoogleIdentity;

const scripts = () =>
  document.head.querySelectorAll('script[src="https://accounts.google.com/gsi/client"]');

describe('loadGoogleIdentity', () => {
  let loadGoogleIdentity: Awaited<ReturnType<typeof load>>;
  beforeEach(async () => {
    vi.resetModules();
    loadGoogleIdentity = await load();
  });
  afterEach(() => {
    scripts().forEach((s) => s.remove());
    delete window.google;
  });

  it('carga el script una sola vez aunque se pida dos veces y resuelve google.accounts.id', async () => {
    const a = loadGoogleIdentity();
    const b = loadGoogleIdentity();
    expect(scripts()).toHaveLength(1);
    const id = { initialize: vi.fn(), renderButton: vi.fn() } as GoogleAccountsId;
    window.google = { accounts: { id } };
    scripts()[0]!.dispatchEvent(new Event('load'));
    expect(await a).toBe(id);
    expect(await b).toBe(id);
    expect(await loadGoogleIdentity()).toBe(id);
    expect(scripts()).toHaveLength(1);
  });

  it('si el script falla rechaza y permite reintentar', async () => {
    const a = loadGoogleIdentity();
    scripts()[0]!.dispatchEvent(new Event('error'));
    await expect(a).rejects.toThrow();
    scripts().forEach((s) => s.remove());
    void loadGoogleIdentity().catch(() => undefined);
    expect(scripts()).toHaveLength(1);
  });
});
