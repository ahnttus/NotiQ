# Hướng dẫn triển khai (Deployment)

## 1. Supabase PostgreSQL

1. Tạo project mới trên https://supabase.com/dashboard.
2. Mở **SQL Editor** và chạy lần lượt:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/seed/seed.sql`
3. Trong **Authentication → Users**, tạo tài khoản admin đầu tiên.
4. Thêm user đó vào bảng `public.admin_users`:
   ```sql
   insert into public.admin_users (user_id, role)
   values ('<AUTH_USER_UUID>', 'admin');
   ```

## 2. Cloudflare Worker (`apps/webhook`)

1. Cài dependencies:
   ```bash
   npm install
   ```
2. Đăng nhập Cloudflare CLI:
   ```bash
   npx wrangler login
   ```
3. Cấu hình secrets (KHÔNG đưa vào git hoặc `wrangler.toml`):
   ```bash
   cd apps/webhook
   npx wrangler secret put META_APP_SECRET
   npx wrangler secret put META_VERIFY_TOKEN
   npx wrangler secret put META_PAGE_ACCESS_TOKEN
   npx wrangler secret put META_PAGE_ID
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   npx wrangler secret put ADMIN_API_SECRET
   ```
4. Deploy:
   ```bash
   npm run deploy
   ```
5. Kiểm tra endpoint `/health`:
   ```text
   https://<worker-name>.<account-subdomain>.workers.dev/health
   ```

## 3. Meta App Webhook

1. Mở Meta for Developers → App → Messenger Settings.
2. Callback URL: `https://<worker-name>.<account-subdomain>.workers.dev/webhook`
3. Verify Token: trùng `META_VERIFY_TOKEN`.
4. Đăng ký event: `messages`, `messaging_postbacks`.
5. Subscribe đúng Fanpage vào App.

## 4. Next.js Dashboard (`apps/dashboard`)

1. Sao chép `apps/dashboard/.env.example` thành `.env.local` khi chạy local.
2. Khi deploy lên Cloudflare Workers (qua OpenNext) hoặc Vercel/hosting tương thích, cấu hình các biến môi trường:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `WEBHOOK_WORKER_URL`
   - `WEBHOOK_ADMIN_API_SECRET` (khớp với `ADMIN_API_SECRET` trên Worker)
