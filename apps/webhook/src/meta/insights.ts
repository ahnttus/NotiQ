import { DEFAULT_GRAPH_API_VERSION } from '../../../../packages/shared/src/index.ts';
import type { Env } from '../env.ts';

export interface MetaPageSummary {
  available: boolean;
  pageName?: string;
  followersCount?: number;
  fanCount?: number;
  engagedUsers28d?: number;
  impressions28d?: number;
  reason?: string;
}

export async function fetchMetaPageSummary(env: Env): Promise<MetaPageSummary> {
  if (!env.META_PAGE_ACCESS_TOKEN || !env.META_PAGE_ID) {
    return {
      available: false,
      reason: 'Chưa cấu hình META_PAGE_ID hoặc META_PAGE_ACCESS_TOKEN trên Worker.',
    };
  }

  const version = env.META_GRAPH_API_VERSION || DEFAULT_GRAPH_API_VERSION;
  const pageId = encodeURIComponent(env.META_PAGE_ID);
  const pageUrl = `https://graph.facebook.com/${version}/${pageId}?fields=name,followers_count,fan_count`;

  try {
    const pageRes = await fetch(pageUrl, {
      headers: { Authorization: `Bearer ${env.META_PAGE_ACCESS_TOKEN}` },
    });
    const pageData = (await pageRes.json().catch(() => ({}))) as {
      name?: string;
      followers_count?: number;
      fan_count?: number;
      error?: { message?: string; code?: number };
    };

    if (!pageRes.ok) {
      return {
        available: false,
        reason:
          pageData.error?.message ||
          `Meta Graph API HTTP ${pageRes.status} (có thể thiếu quyền pages_read_engagement / read_insights).`,
      };
    }

    let engagedUsers28d: number | undefined;
    let impressions28d: number | undefined;

    const insightsUrl = `https://graph.facebook.com/${version}/${pageId}/insights?metric=page_post_engagements,page_impressions_unique&period=days_28`;
    const insightsRes = await fetch(insightsUrl, {
      headers: { Authorization: `Bearer ${env.META_PAGE_ACCESS_TOKEN}` },
    });
    if (insightsRes.ok) {
      const insightsData = (await insightsRes.json().catch(() => ({}))) as {
        data?: Array<{
          name?: string;
          values?: Array<{ value?: number }>;
        }>;
      };
      for (const metric of insightsData.data || []) {
        const latest = metric.values?.[metric.values.length - 1]?.value;
        if (typeof latest !== 'number') continue;
        if (metric.name === 'page_post_engagements') engagedUsers28d = latest;
        if (metric.name === 'page_impressions_unique') impressions28d = latest;
      }
    }

    return {
      available: true,
      pageName: pageData.name,
      followersCount: pageData.followers_count,
      fanCount: pageData.fan_count,
      engagedUsers28d,
      impressions28d,
    };
  } catch (err) {
    return {
      available: false,
      reason: err instanceof Error ? err.message : 'Lỗi kết nối Meta Graph API.',
    };
  }
}
