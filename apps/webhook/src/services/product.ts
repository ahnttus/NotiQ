import type { KnowledgeBaseRecord, ProductRecord } from '../../../../packages/shared/src/index.ts';
import type { SupabaseRestClient } from '../db/supabase.ts';

function scoreMatch(query: string, text: string): number {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const haystack = text.toLowerCase();
  let score = 0;
  for (const w of words) {
    if (haystack.includes(w)) score += 1;
  }
  return score;
}

export async function getAllActiveProducts(
  db: SupabaseRestClient | null,
): Promise<ProductRecord[]> {
  if (!db) return [];
  return (
    (await db.request<ProductRecord[]>(
      'products?select=id,name,description,image_url,price,currency,stock_status,is_active&is_active=eq.true&limit=100',
    )) || []
  );
}

export async function getRelevantProducts(
  db: SupabaseRestClient | null,
  query: string,
  limit = 6,
): Promise<ProductRecord[]> {
  const rows = await getAllActiveProducts(db);
  if (rows.length === 0) return [];

  const ranked = rows
    .map((p) => ({ p, s: scoreMatch(query, `${p.name} ${p.description || ''}`) }))
    .sort((a, b) => b.s - a.s);

  return ranked.slice(0, limit).map((item) => item.p);
}

export async function getRelevantKnowledge(
  db: SupabaseRestClient | null,
  query: string,
  limit = 6,
): Promise<KnowledgeBaseRecord[]> {
  if (!db) return [];
  const rows =
    (await db.request<KnowledgeBaseRecord[]>(
      'knowledge_base?select=id,title,content,category,is_active&is_active=eq.true&limit=50',
    )) || [];

  const ranked = rows
    .map((k) => ({ k, s: scoreMatch(query, `${k.title} ${k.category} ${k.content}`) }))
    .sort((a, b) => b.s - a.s);

  return ranked.slice(0, limit).map((item) => item.k);
}
