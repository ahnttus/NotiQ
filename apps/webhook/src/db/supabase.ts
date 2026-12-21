import type { Env } from '../env.ts';
import { log } from '../utils/logger.ts';

export class SupabaseRestClient {
  private readonly baseUrl: string;
  private readonly serviceKey: string;

  constructor(url: string, serviceKey: string) {
    this.baseUrl = url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
    this.serviceKey = serviceKey;
  }

  static fromEnv(env: Env): SupabaseRestClient | null {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
    return new SupabaseRestClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T | null> {
    // New Supabase `sb_secret_` keys are not JWTs and must only be sent in `apikey`,
    // whereas legacy `service_role` JWTs require `Authorization: Bearer`.
    const isNewSecretKey = this.serviceKey.startsWith('sb_secret_');
    const authHeaders: Record<string, string> = isNewSecretKey
      ? {}
      : { Authorization: `Bearer ${this.serviceKey}` };

    const res = await fetch(`${this.baseUrl}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: this.serviceKey,
        ...authHeaders,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      log('error', 'supabase_request_failed', {
        status: res.status,
        path: path.split('?')[0],
        body: body.slice(0, 200),
      });
      return null;
    }

    if (res.status === 204) return null;
    const text = await res.text();
    if (!text.trim()) return null;
    return JSON.parse(text) as T;
  }
}
