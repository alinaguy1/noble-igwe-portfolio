import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://nobleigwe.vercel.app',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
];

const allowedOrigins = new Set(
  (Deno.env.get('ALLOWED_ORIGINS') || DEFAULT_ALLOWED_ORIGINS.join(','))
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const baseHeaders = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  Vary: 'Origin',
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
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...responseHeaders(origin),
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin') || '';

  if (!allowedOrigins.has(origin)) {
    return jsonResponse({ error: 'Origin not allowed.' }, 403, origin);
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: responseHeaders(origin) });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, origin);
  }

  try {
    const contentType = request.headers.get('Content-Type') || '';
    if (!contentType.toLowerCase().startsWith('application/json')) {
      return jsonResponse({ error: 'Content-Type must be application/json.' }, 415, origin);
    }

    const declaredLength = Number(request.headers.get('Content-Length') || '0');
    if (declaredLength > 8192) {
      return jsonResponse({ error: 'Request body is too large.' }, 413, origin);
    }

    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 8192) {
      return jsonResponse({ error: 'Request body is too large.' }, 413, origin);
    }

    const payload = JSON.parse(rawBody);
    const inquiryId = payload?.inquiry_id;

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

    if (!supabaseUrl || !serviceRoleKey || !resendApiKey) {
      return jsonResponse({ error: 'Notification service is not configured.' }, 503, origin);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [{ data: inquiry, error: inquiryError }, { data: setting }] = await Promise.all([
      admin
        .from('project_inquiries')
        .select(
          'id,name,email,organisation,project_type,description,budget,timeline,reference_urls,created_at,notification_sent_at',
        )
        .eq('id', inquiryId)
        .maybeSingle(),
      admin
        .from('admin_settings')
        .select('value')
        .eq('key', 'inquiry_notification_email')
        .maybeSingle(),
    ]);

    if (inquiryError || !inquiry) {
      return jsonResponse({ error: 'Inquiry not found.' }, 404, origin);
    }

    if (inquiry.notification_sent_at) {
      return jsonResponse({ ok: true, already_sent: true }, 200, origin);
    }

    const recipient = setting?.value || Deno.env.get('INQUIRY_NOTIFICATION_EMAIL');
    if (!recipient) {
      return jsonResponse({ error: 'Notification recipient is not configured.' }, 503, origin);
    }

    // Claim the notification atomically so concurrent requests cannot send duplicates.
    const claimedAt = new Date().toISOString();
    const { data: claim, error: claimError } = await admin
      .from('project_inquiries')
      .update({ notification_sent_at: claimedAt })
      .eq('id', inquiryId)
      .is('notification_sent_at', null)
      .select('id')
      .maybeSingle();

    if (claimError) {
      throw claimError;
    }

    if (!claim) {
      return jsonResponse({ ok: true, already_sent: true }, 200, origin);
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
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: Deno.env.get('RESEND_FROM_EMAIL') || 'Website <onboarding@resend.dev>',
        to: [recipient],
        reply_to: inquiry.email,
        subject: `New project inquiry from ${inquiry.name}`,
        text: message,
      }),
    });

    if (!mailResponse.ok) {
      await admin
        .from('project_inquiries')
        .update({ notification_sent_at: null })
        .eq('id', inquiryId)
        .eq('notification_sent_at', claimedAt);
      return jsonResponse({ error: 'Email delivery failed.' }, 502, origin);
    }

    return jsonResponse({ ok: true }, 200, origin);
  } catch {
    return jsonResponse({ error: 'Unable to send the inquiry notification.' }, 500, origin);
  }
});
