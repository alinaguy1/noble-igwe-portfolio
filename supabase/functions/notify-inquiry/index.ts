import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://nobleigwe.vercel.app',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
];
const MAX_BODY_BYTES = 8192;
const CLAIM_LEASE_MS = 10 * 60 * 1000;
const allowedOrigins = new Set(
  (Deno.env.get('ALLOWED_ORIGINS') || DEFAULT_ALLOWED_ORIGINS.join(','))
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter((origin) => /^https?:\/\//i.test(origin)),
);

const baseHeaders = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  Vary: 'Origin',
  'X-Content-Type-Options': 'nosniff',
};

function responseHeaders(origin: string) {
  return {
    ...baseHeaders,
    ...(allowedOrigins.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  origin: string,
  extraHeaders: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...responseHeaders(origin),
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

class BodyTooLargeError extends Error {}

async function readLimitedBody(request: Request): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return '';

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function clientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (
    request.headers.get('cf-connecting-ip')?.trim() ||
    forwarded ||
    request.headers.get('x-real-ip')?.trim() ||
    null
  );
}

async function hashRateLimitKey(ip: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(salt),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

Deno.serve(async (request) => {
  const origin = (request.headers.get('Origin') || '').replace(/\/$/, '');

  if (!allowedOrigins.has(origin)) {
    return jsonResponse({ error: 'Origin not allowed.' }, 403, origin);
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: responseHeaders(origin) });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, origin, { Allow: 'POST, OPTIONS' });
  }

  let admin: ReturnType<typeof createClient> | null = null;
  let inquiryId: string | null = null;
  let claimedAt: string | null = null;

  try {
    const contentType = request.headers.get('Content-Type') || '';
    if (!/^application\/json(?:\s*;|\s*$)/i.test(contentType)) {
      return jsonResponse({ error: 'Content-Type must be application/json.' }, 415, origin);
    }

    const declaredLength = request.headers.get('Content-Length');
    if (declaredLength && (!/^\d+$/.test(declaredLength) || Number(declaredLength) > MAX_BODY_BYTES)) {
      return jsonResponse({ error: 'Request body is too large or invalid.' }, 413, origin);
    }

    let payload: unknown;
    try {
      payload = JSON.parse(await readLimitedBody(request));
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return jsonResponse({ error: 'Request body is too large.' }, 413, origin);
      }
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400, origin);
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload) ||
      Object.keys(payload).some((key) => key !== 'inquiry_id')
    ) {
      return jsonResponse({ error: 'Invalid request body.' }, 400, origin);
    }

    inquiryId = (payload as { inquiry_id?: unknown }).inquiry_id as string;
    if (
      typeof inquiryId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        inquiryId,
      )
    ) {
      return jsonResponse({ error: 'Invalid inquiry identifier.' }, 400, origin);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    const rateLimitSalt = Deno.env.get('RATE_LIMIT_SALT');
    const ip = clientIp(request);

    if (!supabaseUrl || !serviceRoleKey || !resendApiKey || !rateLimitSalt || rateLimitSalt.length < 32 || !ip) {
      return jsonResponse({ error: 'Notification service is not configured.' }, 503, origin);
    }

    admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const keyHash = await hashRateLimitKey(ip, rateLimitSalt);
    const { data: allowed, error: rateLimitError } = await admin.rpc('consume_edge_rate_limit', {
      p_key_hash: keyHash,
      p_max_requests: 10,
      p_window_seconds: 600,
    });
    if (rateLimitError) throw rateLimitError;
    if (allowed !== true) {
      return jsonResponse(
        { error: 'Too many notification attempts. Please try again later.' },
        429,
        origin,
        { 'Retry-After': '600' },
      );
    }

    const [{ data: inquiry, error: inquiryError }, { data: setting, error: settingError }] =
      await Promise.all([
        admin
          .from('project_inquiries')
          .select(
            'id,name,email,organisation,project_type,description,budget,timeline,reference_urls,created_at,notification_sent_at,notification_claimed_at',
          )
          .eq('id', inquiryId)
          .maybeSingle(),
        admin
          .from('admin_settings')
          .select('value')
          .eq('key', 'inquiry_notification_email')
          .maybeSingle(),
      ]);

    if (inquiryError || settingError) throw inquiryError || settingError;
    if (!inquiry) return jsonResponse({ error: 'Inquiry not found.' }, 404, origin);

    if (inquiry.notification_sent_at) {
      return jsonResponse({ ok: true, already_sent: true }, 200, origin);
    }

    const recipient = (setting?.value || Deno.env.get('INQUIRY_NOTIFICATION_EMAIL') || '').trim();
    if (!isValidEmail(recipient)) {
      return jsonResponse({ error: 'Notification recipient is not configured correctly.' }, 503, origin);
    }

    // A lease can be reclaimed after a crashed invocation. The atomic update
    // ensures only one live invocation owns the notification at a time.
    claimedAt = new Date().toISOString();
    const expiredBefore = new Date(Date.now() - CLAIM_LEASE_MS).toISOString();
    const { data: claim, error: claimError } = await admin
      .from('project_inquiries')
      .update({ notification_claimed_at: claimedAt })
      .eq('id', inquiryId)
      .is('notification_sent_at', null)
      .or(`notification_claimed_at.is.null,notification_claimed_at.lt.${expiredBefore}`)
      .select('id')
      .maybeSingle();

    if (claimError) throw claimError;
    if (!claim) {
      const { data: latest, error: latestError } = await admin
        .from('project_inquiries')
        .select('notification_sent_at')
        .eq('id', inquiryId)
        .maybeSingle();
      if (latestError) throw latestError;
      if (latest?.notification_sent_at) {
        return jsonResponse({ ok: true, already_sent: true }, 200, origin);
      }
      return jsonResponse({ error: 'Notification is already being processed.' }, 409, origin);
    }

    const message = [
      'New project inquiry',
      '',
      `Name: ${inquiry.name}`,
      `Email: ${inquiry.email}`,
      `Organisation: ${inquiry.organisation}`,
      `Project: ${inquiry.project_type}`,
      `Budget: ${inquiry.budget}`,
      `Timeline: ${inquiry.timeline}`,
      `References: ${inquiry.reference_urls}`,
      '',
      inquiry.description,
    ].join('\n');

    const mailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `project-inquiry-${inquiryId}`,
      },
      body: JSON.stringify({
        from: Deno.env.get('RESEND_FROM_EMAIL') || 'Website <onboarding@resend.dev>',
        to: [recipient],
        reply_to: inquiry.email,
        subject: `New project inquiry from ${inquiry.name.replace(/[\r\n]+/g, ' ').slice(0, 120)}`,
        text: message,
      }),
    });

    if (!mailResponse.ok) {
      await admin
        .from('project_inquiries')
        .update({ notification_claimed_at: null })
        .eq('id', inquiryId)
        .eq('notification_claimed_at', claimedAt);
      claimedAt = null;
      return jsonResponse({ error: 'Email delivery failed.' }, 502, origin);
    }

    const { error: sentError } = await admin
      .from('project_inquiries')
      .update({
        notification_sent_at: new Date().toISOString(),
        notification_claimed_at: null,
      })
      .eq('id', inquiryId)
      .eq('notification_claimed_at', claimedAt);
    if (sentError) throw sentError;

    claimedAt = null;
    return jsonResponse({ ok: true }, 200, origin);
  } catch {
    if (admin && inquiryId && claimedAt) {
      await admin
        .from('project_inquiries')
        .update({ notification_claimed_at: null })
        .eq('id', inquiryId)
        .eq('notification_claimed_at', claimedAt);
    }
    return jsonResponse({ error: 'Unable to send the inquiry notification.' }, 500, origin);
  }
});
