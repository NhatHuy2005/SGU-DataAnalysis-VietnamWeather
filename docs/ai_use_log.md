# Nhật ký sử dụng AI

## Nhật ký theo giai đoạn

| Ngày / giai đoạn | Giai đoạn đồ án | Công cụ | Nội dung AI hỗ trợ | Cách nhóm kiểm chứng / chỉnh sửa | Trạng thái |
|---|---|---|---|---|---|
| 01/11/2026 | Xác định đề tài | Gemini  | Gợi ý cách thu hẹp bài toán, mục tiêu và câu hỏi nghiên cứu về thời tiết Việt Nam | Nhóm chọn câu hỏi phù hợp với yêu cầu môn học và dữ liệu sẵn có | Nhóm xác nhận ngày và việc đã dùng AI |
| 05/11/2026 | Tìm và thu thập dữ liệu | Gemini và Chat GPT | Gợi ý từ khóa tìm dữ liệu và các trường thời tiết cần có | Đối chiếu trang tải dữ liệu, tên cột, phạm vi ngày và số địa danh | Nhóm xác nhận ngày và nguồn dữ liệu |
| 09/11/2026 | Khám phá dữ liệu (EDA) | Codex | Gợi ý thống kê mô tả, kiểm tra giá trị thiếu/trùng và biểu đồ ban đầu | Chạy lại bằng CSV gốc; tự xem xét biểu đồ và số liệu | Nhóm xác nhận ngày và nội dung |
| 13/11/2026 | Tiền xử lý và tạo biến | Codex | Gợi ý cách chuyển kiểu ngày, xử lý khoảng trống và tạo biến phục vụ phân tích | Không nội suy ngày 29/02 bị thiếu; kiểm tra công thức và đơn vị | Nhóm xác nhận ngày và nội dung |
| 17/11/2026 | Phân cụm | Codex | Giải thích chuẩn hóa, K-Means, phân cụm phân cấp và Silhouette | Chạy mô hình với seed đã ghi; so sánh nhãn và chỉ số | Nhóm xác nhận ngày và nội dung |
| 21/11/2026 | Dự báo và đánh giá | Codex | Gợi ý baseline, đặc trưng trễ và cách chia train/test theo thời gian | Kiểm tra rò rỉ dữ liệu; tự chạy MAE, RMSE và R² | Nhóm xác nhận ngày và nội dung |
| 25/11/2026 | Xây dựng ứng dụng web | Codex | Gợi ý cấu trúc giao diện Next.js/React, bộ lọc và cách trình bày kết quả | Build ứng dụng; kiểm tra API đọc đúng `weather.csv` | Nhóm xác nhận ngày và nội dung |
| 29/11/2026 | Viết và hoàn thiện báo cáo | Gemini,Chat GPT  | Gợi ý bố cục báo cáo, bảng/biểu đồ và phần giới hạn | Đối chiếu mọi con số với kết quả chạy từ mã; bổ sung nguồn và trích dẫn | Nhóm xác nhận ngày và nội dung |
| 02/12/2026 | Cập nhật theo bộ dữ liệu `weather.csv` | ChatGPT/Codex | Chuyển API, pipeline Python, notebook, từ điển dữ liệu, README và báo cáo sang schema 10 cột; ghi rõ biến dẫn xuất và ngày nhuận thiếu | Đối chiếu kích thước, cột, ngày, số địa danh của CSV; sinh lại báo cáo và build Next.js | Đã thực hiện trong phiên làm việc này; nhóm kiểm tra lại trước khi nộp |

Nhật ký này ghi nhận AI hỗ trợ lên ý tưởng, giải thích phương pháp và tạo bản nháp mã/tài liệu. AI không thay thế việc nhóm kiểm tra dữ liệu, chạy mô hình, diễn giải kết quả và xác minh nguồn/giấy phép. Cập nhật nhật ký nếu nhóm tiếp tục dùng AI.
