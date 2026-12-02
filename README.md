# Phân tích thời tiết Việt Nam

Đồ án môn Phân tích dữ liệu về khám phá thời tiết, phân cụm đặc trưng khí tượng và dự báo nhiệt độ.

## Dữ liệu

Tệp đầu vào `data/raw/weather.csv` là bộ **Vietnam Weather Data** trên [Kaggle](https://www.kaggle.com/datasets/vanviethieuanh/vietnam-weather-data). Tệp gồm **181.960 dòng, 10 cột và 40 nhãn địa danh**, trong giai đoạn **2009-01-01 đến 2021-06-18**. Mỗi địa danh có 4.549 quan sát. Dữ liệu không có ngày 29/02 trong các năm nhuận.

Các cột gốc: `province`, `max`, `min`, `wind`, `wind_d`, `rain`, `humidi`, `cloud`, `pressure`, `date`. Bộ dữ liệu không có cột nhiệt độ trung bình hoặc miền địa lý. Phân tích tạo nhiệt độ trung bình ước tính từ `(max + min) / 2`; nhãn ba miền trong ứng dụng được nhóm dự án gán theo tên địa danh.

## Chạy web app Next.js

Cài Node.js, mở Terminal tại thư mục dự án rồi chạy:

```powershell
npm.cmd install
npm.cmd run dev
```

Mở `http://localhost:3000`. Web app có bộ lọc miền/địa danh/ngày kèm nút đặt lại mặc định; EDA; so sánh địa danh; K-Means (chọn số cụm `k` và tải CSV cụm); đánh giá dự báo bằng Naive, trung bình trượt 7 ngày, ARIMA(1,0,0), Ridge (chuẩn hóa Z-score + `sin/cos` tháng, chọn tỷ lệ chia và `alpha`, hiển thị MAE/RMSE/R²); thẻ **Tái lập** xuất hồ sơ JSON/CSV; tải CSV đã lọc. API đọc trực tiếp `data/raw/weather.csv`.


## Cấu trúc dự án

- `data/raw/weather.csv`: dữ liệu đầu vào
- `app/page.tsx`: giao diện React
- `app/api/weather/route.ts`: API cung cấp dữ liệu CSV
- `app/globals.css`: giao diện responsive
- `src/analysis.py`: nạp dữ liệu, phân cụm và đánh giá dự báo
- `notebooks/`: các bước EDA, phân cụm và dự báo
- `docs/`: từ điển dữ liệu và nhật ký sử dụng AI
- `results/`: biểu đồ và kết quả thực nghiệm

## Phương pháp

Phân cụm dùng K-Means và phân cụm phân cấp trên các biến khí tượng đã chuẩn hóa. Dự báo dùng cách chia theo thời gian 80/20 riêng từng địa danh. Khi tạo chuỗi, ngày 29/02 bị thiếu được giữ là khoảng trống, không nội suy. Xem [từ điển dữ liệu](docs/data_dictionary.md) để biết rõ biến gốc và biến dẫn xuất.
