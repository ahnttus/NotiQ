# Meta App Review Checklist

Chuẩn bị tài liệu này trước khi chuyển App sang **Live Mode** và phục vụ người dùng ngoài danh sách tester/admin.

- [ ] Chỉ xin quyền cần thiết: `pages_messaging`, `pages_manage_metadata` (và `pages_read_engagement` nếu thực sự dùng).
- [ ] Privacy Policy URL công khai hoạt động: `https://<dashboard-domain>/privacy`.
- [ ] Data Deletion URL công khai hoạt động: `https://<dashboard-domain>/data-deletion`.
- [ ] Quay video screencast thể hiện rõ luồng: khách nhắn tin → bot nhận & phản hồi trong cửa sổ 24h → nhân viên tạm dừng bot và tiếp quản trên Dashboard.
- [ ] Chuẩn bị mô tả use case tiếng Anh/Việt rõ ràng cho từng quyền.
- [ ] Kiểm tra điều kiện Business Verification nếu Meta yêu cầu.
- [ ] Kiểm thử lại toàn bộ luồng sau khi được cấp Advanced Access.
