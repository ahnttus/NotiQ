import { DEFAULT_GRAPH_API_VERSION, truncateMessengerText } from '../../../../packages/shared/src/index.ts';
import type { Env } from '../env.ts';
import { log } from '../utils/logger.ts';

export interface SendMessageResult {
  ok: boolean;
  messageId?: string;
  status?: number;
  error?: string;
}

export interface MessengerPostbackButton {
  title: string;
  payload: string;
}

export interface MessengerQuickReplyItem {
  title: string;
  payload: string;
}

async function callMetaSendApi(
  env: Env,
  pageId: string,
  recipientPsid: string,
  message: Record<string, unknown>,
): Promise<SendMessageResult> {
  if (!env.META_PAGE_ACCESS_TOKEN) {
    return { ok: false, error: 'Missing META_PAGE_ACCESS_TOKEN' };
  }

  const version = env.META_GRAPH_API_VERSION || DEFAULT_GRAPH_API_VERSION;
  const endpoint = `https://graph.facebook.com/${version}/${encodeURIComponent(pageId)}/messages`;
  const payload = {
    recipient: { id: recipientPsid },
    messaging_type: 'RESPONSE',
    message,
  };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.META_PAGE_ACCESS_TOKEN}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => ({}))) as {
      message_id?: string;
      error?: { message?: string; code?: number };
    };

    if (!res.ok) {
      log('error', 'meta_send_failed', {
        status: res.status,
        pageId,
        errorCode: data.error?.code,
        errorMessage: data.error?.message,
      });
      return {
        ok: false,
        status: res.status,
        error: data.error?.message || `Meta API HTTP ${res.status}`,
      };
    }

    return { ok: true, status: res.status, messageId: data.message_id };
  } catch (err) {
    log('error', 'meta_send_exception', { error: err instanceof Error ? err.message : String(err) });
    return { ok: false, error: 'Network error calling Meta Send API' };
  }
}

export async function sendMessengerText(
  env: Env,
  pageId: string,
  recipientPsid: string,
  text: string,
): Promise<SendMessageResult> {
  return callMetaSendApi(env, pageId, recipientPsid, {
    text: truncateMessengerText(text),
  });
}

export async function sendMessengerButtons(
  env: Env,
  pageId: string,
  recipientPsid: string,
  text: string,
  buttons: MessengerPostbackButton[],
): Promise<SendMessageResult> {
  return callMetaSendApi(env, pageId, recipientPsid, {
    attachment: {
      type: 'template',
      payload: {
        template_type: 'button',
        text: truncateMessengerText(text, 640),
        buttons: buttons.slice(0, 3).map((b) => ({
          type: 'postback',
          title: b.title.slice(0, 20),
          payload: b.payload,
        })),
      },
    },
  });
}

export async function sendMessengerQuickReplies(
  env: Env,
  pageId: string,
  recipientPsid: string,
  text: string,
  quickReplies: MessengerQuickReplyItem[],
): Promise<SendMessageResult> {
  if (quickReplies.length === 0) {
    return sendMessengerText(env, pageId, recipientPsid, text);
  }
  return callMetaSendApi(env, pageId, recipientPsid, {
    text: truncateMessengerText(text),
    quick_replies: quickReplies.slice(0, 13).map((q) => ({
      content_type: 'text',
      title: q.title.slice(0, 20),
      payload: q.payload,
    })),
  });
}

export async function sendMessengerImage(
  env: Env,
  pageId: string,
  recipientPsid: string,
  imageUrl: string,
): Promise<SendMessageResult> {
  return callMetaSendApi(env, pageId, recipientPsid, {
    attachment: {
      type: 'image',
      payload: {
        url: imageUrl,
        is_reusable: true,
      },
    },
  });
}
