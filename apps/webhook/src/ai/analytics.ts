import { DEFAULT_GEMINI_MODEL } from '../../../../packages/shared/src/index.ts';
import type { SupabaseRestClient } from '../db/supabase.ts';
import type { Env } from '../env.ts';
import { log } from '../utils/logger.ts';

export interface AiAnalyticsReview {
  sentimentSummary: string;
  buyerVsBrowserInsight: string;
  weaknesses: string[];
  policyRisks: string[];
  recommendations: string[];
  sampleSize: number;
}

export function redactMessagePii(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]')
    .replace(/(?:\+?\d[\d\s.-]{6,14}\d)/g, '[PHONE]')
    .trim();
}

export async function generateAnalyticsReview(
  env: Env,
  db: SupabaseRestClient | null,
): Promise<{ ok: boolean; review?: AiAnalyticsReview; error?: string }> {
  if (!env.GEMINI_API_KEY) {
    return { ok: false, error: 'Chưa cấu hình GEMINI_API_KEY trên Worker.' };
  }
  if (!db) {
    return { ok: false, error: 'Chưa cấu hình kết nối Supabase trên Worker.' };
  }

  const [messages, orders, handoffs] = await Promise.all([
    db.request<Array<{ direction: string; text: string; created_at: string }>>(
      'messages?select=direction,text,created_at&order=created_at.desc&limit=80',
    ),
    db.request<Array<{ status: string; total_amount: number }>>(
      'orders?select=status,total_amount&limit=100',
    ),
    db.request<Array<{ reason: string; status: string }>>(
      'handoffs?select=reason,status&limit=50',
    ),
  ]);

  const msgList = messages || [];
  if (msgList.length === 0) {
    return {
      ok: true,
      review: {
        sentimentSummary: 'Chưa có đủ dữ liệu tin nhắn thực tế để phân tích tâm lý khách hàng.',
        buyerVsBrowserInsight: 'Cần thêm hội thoại phát sinh trên Messenger để phân loại hành vi mua và tham khảo.',
        weaknesses: ['Chưa có dữ liệu hội thoại để đánh giá điểm thiếu sót.'],
        policyRisks: ['Chưa phát hiện dấu hiệu sai phạm chính sách.'],
        recommendations: ['Tiếp tục thu thập hội thoại thực tế và kiểm tra lại sau khi có ít nhất 10–20 tin nhắn.'],
        sampleSize: 0,
      },
    };
  }

  const anonymizedTranscript = msgList
    .slice()
    .reverse()
    .map((m) => `${m.direction === 'inbound' ? 'Khách' : 'Bot/Shop'}: ${redactMessagePii(m.text)}`)
    .join('\n');

  const orderCount = (orders || []).length;
  const handoffReasons = (handoffs || []).map((h) => h.reason).filter(Boolean).slice(0, 10);

  const prompt = [
    'Bạn là chuyên gia phân tích dữ liệu CSKH & vận hành Fanpage Facebook Messenger.',
    'Hãy phân tích trung thực dựa CHỈ trên dữ liệu ẩn danh dưới đây (tuyệt đối không bịa số liệu nhân khẩu học nếu không có trong dữ liệu).',
    `Tổng số đơn ghi nhận gần đây: ${orderCount}.`,
    handoffReasons.length > 0 ? `Lý do chuyển nhân viên gần đây: ${handoffReasons.join('; ')}` : '',
    '\nLịch sử tin nhắn gần nhất (đã ẩn PII):',
    '<transcript>',
    anonymizedTranscript,
    '</transcript>',
    '\nHãy trả về JSON hợp lệ theo đúng schema sau (chỉ trả JSON, không markdown code fence):',
    '{"sentimentSummary":"tóm tắt tâm lý và mức độ hài lòng của khách","buyerVsBrowserInsight":"phân tích nhóm khách có ý định mua vs khách chỉ tham khảo giá/thông tin","weaknesses":["điểm thiếu sót hoặc bot/shop làm chưa tốt"],"policyRisks":["nguy cơ sai phạm chính sách Meta hoặc rủi ro CSKH, nếu không có ghi rõ Không phát hiện"],"recommendations":["đề xuất cải thiện cụ thể cho FAQ, sản phẩm hoặc prompt"]}',
  ]
    .filter(Boolean)
    .join('\n');

  const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 900,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      log('error', 'analytics_gemini_failed', { status: res.status, model });
      return { ok: false, error: `Gemini API trả lỗi HTTP ${res.status}.` };
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as Partial<AiAnalyticsReview>;

    return {
      ok: true,
      review: {
        sentimentSummary: String(parsed.sentimentSummary || 'Chưa có nhận xét.'),
        buyerVsBrowserInsight: String(parsed.buyerVsBrowserInsight || 'Chưa có nhận xét.'),
        weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses.map(String) : [],
        policyRisks: Array.isArray(parsed.policyRisks) ? parsed.policyRisks.map(String) : [],
        recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.map(String) : [],
        sampleSize: msgList.length,
      },
    };
  } catch (err) {
    log('error', 'analytics_gemini_exception', {
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: 'Không thể phân tích phản hồi từ Gemini.' };
  }
}
