import { enrichProfile } from '../src/lib/enrichment.js';
import type { DetectedProfile, EnrichmentProvider } from '../src/lib/types';

const VALID_PROVIDERS = new Set<EnrichmentProvider>([
  'demo',
  'hunter',
  'apollo',
  'pdl',
]);

function getServerEnvKey(provider: EnrichmentProvider): string {
  if (provider === 'hunter') return process.env.HUNTER_API_KEY ?? '';
  if (provider === 'apollo') return process.env.APOLLO_API_KEY ?? '';
  if (provider === 'pdl') return process.env.PDL_API_KEY ?? '';
  return '';
}

function errorStatus(message: string): number {
  if (/\(401\)|\(403\)|rejected the API key/i.test(message)) return 401;
  if (/\(402\)|insufficient credits/i.test(message)) return 402;
  if (/\(404\)|No matching contact/i.test(message)) return 404;
  if (/\(429\)|rate limit/i.test(message)) return 429;
  return 502;
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => null)) as {
      profile?: Partial<DetectedProfile>;
      provider?: string;
      revealPersonalEmails?: boolean;
    } | null;

    if (!body || !body.provider || !VALID_PROVIDERS.has(body.provider as EnrichmentProvider)) {
      return Response.json(
        { ok: false, error: 'Invalid enrichment provider.' },
        { status: 400 },
      );
    }

    const provider = body.provider as EnrichmentProvider;
    const raw = body.profile;
    if (!raw || (!raw.fullName?.trim() && !raw.linkedinUrl?.trim())) {
      return Response.json(
        { ok: false, error: 'Provide at least a full name or LinkedIn profile URL.' },
        { status: 400 },
      );
    }

    const profile: DetectedProfile = {
      id: raw.id || raw.linkedinUrl || raw.fullName || String(Date.now()),
      fullName: (raw.fullName ?? '').trim(),
      firstName: (raw.firstName ?? '').trim(),
      lastName: (raw.lastName ?? '').trim(),
      title: (raw.title ?? '').trim(),
      company: (raw.company ?? '').trim(),
      companyDomain: raw.companyDomain?.trim() || undefined,
      location: (raw.location ?? '').trim(),
      linkedinUrl: (raw.linkedinUrl ?? '').trim(),
      avatarInitials: (raw.avatarInitials ?? '?').slice(0, 2).toUpperCase(),
    };

    // Prefer user-supplied key from header (never logged or persisted); fall back to server env vars.
    const headerKey = request.headers.get('x-provider-key')?.trim() ?? '';
    const apiKey = headerKey || getServerEnvKey(provider);

    if (provider !== 'demo' && !apiKey) {
      return Response.json(
        {
          ok: false,
          error: `Add your ${provider.toUpperCase()} API key in Settings (or configure ${provider.toUpperCase()}_API_KEY on Vercel).`,
        },
        { status: 400 },
      );
    }

    const data = await enrichProfile(
      profile,
      provider,
      apiKey,
      Boolean(body.revealPersonalEmails),
    );
    return Response.json({ ok: true, data });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Enrichment request failed.';
    console.error('[api/enrich]', message);
    return Response.json({ ok: false, error: message }, { status: errorStatus(message) });
  }
}
