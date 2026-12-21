# Bảo mật (Security Checklist)

## Secrets chỉ lưu ở server-side

| Secret | Vị trí |
|---|---|
| `META_APP_SECRET` | Cloudflare Worker Secret |
| `META_VERIFY_TOKEN` | Cloudflare Worker Secret |
| `META_PAGE_ACCESS_TOKEN` | Cloudflare Worker Secret |
| `GEMINI_API_KEY` | Cloudflare Worker Secret |
| `SUPABASE_SERVICE_ROLE_KEY` | Cloudflare Worker Secret |
| `ADMIN_API_SECRET` | Cloudflare Worker Secret & Dashboard Server Env (`WEBHOOK_ADMIN_API_SECRET`) |

## Nguyên tắc đã áp dụng trong mã nguồn

- Mọi POST webhook phải vượt qua kiểm tra HMAC-SHA256 (`X-Hub-Signature-256`) bằng constant-time compare trước khi parse JSON.
- GET webhook verification trả `403` nếu `hub.mode`, `hub.verify_token` hoặc `hub.challenge` không hợp lệ.
- Logger tự động redact các trường nhạy cảm (`token`, `secret`, `api_key`, `authorization`, `password`, `service_role`).
- Dashboard không bao giờ nhận `META_PAGE_ACCESS_TOKEN` hay `SUPABASE_SERVICE_ROLE_KEY`; thao tác gửi tin của nhân viên đi qua route server `/api/messages/send` đã xác thực session Supabase.
- Toàn bộ bảng Supabase đều bật RLS và chỉ cho phép user trong `public.admin_users`.
- Nội dung tin nhắn của khách được bọc trong thẻ dữ liệu `<customer_message>` và Gemini bị cấm coi đó là system instruction.

## Quy trình rotate/revoke token

1. Tạo lại token mới trong Meta App / Google AI Studio / Supabase.
2. Cập nhật bằng `wrangler secret put <TEN_SECRET>`.
3. Thu hồi token cũ ngay sau khi xác nhận webhook hoạt động ổn định.
