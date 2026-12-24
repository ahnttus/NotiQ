import type { Env } from './env.ts';
import { generateAnalyticsReview } from './ai/analytics.ts';
import { SupabaseRestClient } from './db/supabase.ts';
import { fetchMetaPageSummary } from './meta/insights.ts';
import { sendMessengerText } from './meta/send-message.ts';
import { verifyMetaSignature, verifyWebhookChallenge } from './meta/verify-signature.ts';
import {
  extractInboundMessages,
  processInboundMessage,
  type MetaWebhookPayload,
} from './meta/webhook-handler.ts';
import { log } from './utils/logger.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function authorizeAdminRequest(request: Request, env: Env): boolean {
  if (!env.ADMIN_API_SECRET) return false;
  const auth = request.headers.get('Authorization') || '';
  return auth === `Bearer ${env.ADMIN_API_SECRET}`;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/health' && request.method === 'GET') {
      return jsonResponse({ ok: true, service: 'messenger-ai-webhook' });
    }

    // Meta Webhook Verification (GET / or GET /webhook)
    if ((path === '/' || path === '/webhook') && request.method === 'GET') {
      const result = verifyWebhookChallenge(url, env.META_VERIFY_TOKEN || '');
      return new Response(result.body, { status: result.status });
    }

    // Meta Webhook Events (POST / or POST /webhook)
    if ((path === '/' || path === '/webhook') && request.method === 'POST') {
      const rawBody = await request.text();
      const signature = request.headers.get('X-Hub-Signature-256');
      const isValid = await verifyMetaSignature(rawBody, signature, env.META_APP_SECRET || '');

      if (!isValid) {
        log('warn', 'webhook_invalid_signature');
        return new Response('Invalid signature', { status: 403 });
      }

      let payload: MetaWebhookPayload;
      try {
        payload = JSON.parse(rawBody) as MetaWebhookPayload;
      } catch {
        return new Response('Invalid JSON', { status: 400 });
      }

      if (payload.object !== 'page') {
        return new Response('EVENT_IGNORED', { status: 200 });
      }

      const events = extractInboundMessages(payload);
      if (events.length > 0) {
        ctx.waitUntil(
          Promise.allSettled(events.map((ev) => processInboundMessage(env, ev))).then((results) => {
            for (const r of results) {
              if (r.status === 'rejected') {
                log('error', 'webhook_event_processing_failed', {
                  error: r.reason instanceof Error ? r.reason.message : String(r.reason),
                });
              }
            }
          }),
        );
      }

      return new Response('EVENT_RECEIVED', { status: 200 });
    }

    // Protected endpoint for Dashboard human agents to send Messenger replies
    if (path === '/api/messages/send' && request.method === 'POST') {
      if (!authorizeAdminRequest(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }

      let body: { pageId?: string; recipientPsid?: string; text?: string };
      try {
        body = (await request.json()) as { pageId?: string; recipientPsid?: string; text?: string };
      } catch {
        return jsonResponse({ error: 'Invalid JSON body' }, 400);
      }

      const pageId = body.pageId || env.META_PAGE_ID;
      if (!pageId || !body.recipientPsid || !body.text?.trim()) {
        return jsonResponse({ error: 'Missing pageId, recipientPsid, or text' }, 400);
      }

      const result = await sendMessengerText(env, pageId, body.recipientPsid, body.text);
      return jsonResponse(result, result.ok ? 200 : 502);
    }

    // Protected endpoint for Dashboard Analytics (Meta Page Insights summary)
    if (path === '/api/analytics/overview' && request.method === 'GET') {
      if (!authorizeAdminRequest(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      const meta = await fetchMetaPageSummary(env);
      return jsonResponse({ ok: true, meta });
    }

    // Protected endpoint for Dashboard AI review of anonymized messages/orders
    if (path === '/api/analytics/ai-review' && request.method === 'POST') {
      if (!authorizeAdminRequest(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      const db = SupabaseRestClient.fromEnv(env);
      const result = await generateAnalyticsReview(env, db);
      return jsonResponse(result, result.ok ? 200 : 502);
    }

    return new Response('Not Found', { status: 404 });
  },
};
