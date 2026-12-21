-- Sample seed data for Messenger AI Assistant MVP
insert into public.bot_settings (id, enabled, model, max_reply_chars)
values (1, true, 'gemini-3.5-flash-lite', 1200)
on conflict (id) do nothing;

insert into public.products (name, description, price, currency, stock_status, is_active)
values
  ('Gói Cơ Bản', 'Sản phẩm mẫu dành cho khách hàng mới bắt đầu.', 199000, 'VND', 'in_stock', true),
  ('Gói Nâng Cao', 'Sản phẩm mẫu có đầy đủ tính năng hỗ trợ.', 499000, 'VND', 'in_stock', true),
  ('Phụ Kiện Kèm Theo', 'Phụ kiện chính hãng bảo hành 6 tháng.', 120000, 'VND', 'low_stock', true)
on conflict do nothing;

insert into public.knowledge_base (title, content, category, is_active)
values
  (
    'Giờ làm việc',
    'Shop hỗ trợ trực tuyến từ 8:00 đến 22:00 tất cả các ngày trong tuần. Ngoài giờ làm việc, trợ lý AI sẽ ghi nhận thông tin và nhân viên phản hồi vào sáng hôm sau.',
    'faq',
    true
  ),
  (
    'Chính sách đổi trả',
    'Khách hàng được đổi sản phẩm lỗi do nhà sản xuất trong vòng 7 ngày kể từ khi nhận hàng, với điều kiện còn nguyên tem mác và hóa đơn.',
    'policy',
    true
  ),
  (
    'Thông tin giao hàng',
    'Shop giao hàng toàn quốc qua đơn vị vận chuyển. Thời gian giao hàng cụ thể và phí ship sẽ được nhân viên xác nhận theo địa chỉ nhận hàng.',
    'shipping',
    true
  )
on conflict do nothing;
