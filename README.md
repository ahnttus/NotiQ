# Messenger AI Assistant

Hệ thống chatbot Facebook Messenger tự chủ sử dụng **Meta Messenger Platform API**, **Cloudflare Workers**, **Gemini API**, **Supabase PostgreSQL** và **Next.js Dashboard**.

## Cấu trúc thư mục

- `packages/shared/`: Kiểu dữ liệu, hằng số, system prompt mặc định, kiểm tra cửa sổ 24h và từ khóa escalation.
- `apps/webhook/`: Cloudflare Worker (TypeScript) xử lý xác minh Webhook, HMAC-SHA256 signature, lọc echo, dedup, tra cứu Supabase, gọi Gemini và Meta Send API.
- `apps/dashboard/`: Next.js App Router Dashboard (đăng nhập Supabase Auth, Overview, Inbox & Handoff, Products, Knowledge Base, AI Settings, Integrations, Audit, Privacy Policy, Data Deletion).
- `supabase/`: Migration schema + RLS (`migrations/0001_initial_schema.sql`) và dữ liệu mẫu (`seed/seed.sql`).
- `docs/`: Hướng dẫn triển khai, bảo mật và Meta App Review.

## Chạy kiểm thử nhanh (không cần credentials)

```bash
npm run test:webhook
```

## Tài liệu

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [docs/SECURITY.md](docs/SECURITY.md)
- [docs/META_APP_REVIEW.md](docs/META_APP_REVIEW.md)
