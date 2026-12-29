import { testProviderKey } from '../src/lib/enrichment.js';
import type { EnrichmentProvider } from '../src/lib/types';

type LiveProvider = Exclude<EnrichmentProvider, 'demo'>;
const LIVE_PROVIDERS = new Set<LiveProvider>(['hunter', 'apollo', 'pdl']);

function getServerEnvKey(provider: LiveProvider): string {
  if (provider === 'hunter') return process.env.HUNTER_API_KEY ?? '';
  if (provider === 'apollo') return process.env.APOLLO_API_KEY ?? '';
  return process.env.PDL_API_KEY ?? '';
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => null)) as {
      provider?: string;
    } | null;

    if (!body?.provider || !LIVE_PROVIDERS.has(body.provider as LiveProvider)) {
      return Response.json(
        { ok: false, error: 'Invalid provider.' },
        { status: 400 },
      );
    }

    const provider = body.provider as LiveProvider;
    const headerKey = request.headers.get('x-provider-key')?.trim() ?? '';
    const apiKey = headerKey || getServerEnvKey(provider);

    if (!apiKey) {
      return Response.json(
        { ok: false, error: 'Please enter an API key first.' },
        { status: 400 },
      );
    }

    const data = await testProviderKey(provider, apiKey);
    return Response.json({ ok: true, data });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Key verification failed.';
    console.error('[api/test-key]', message);
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}
