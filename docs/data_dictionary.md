# Từ điển dữ liệu

Tệp chính: `data/raw/weather.csv` — 181.960 dòng, 10 cột gốc, 40 nhãn địa danh, từ 2009-01-01 đến 2021-06-18. Mỗi nhãn địa danh có 4.549 quan sát. CSV không có ô thiếu hoặc dòng trùng hoàn toàn. Ba ngày nhuận 2012-02-29, 2016-02-29 và 2020-02-29 không xuất hiện; không nội suy các ngày này.

| Cột gốc | Ý nghĩa | Đơn vị / kiểu |
|---|---|---|
| `province` | Tên tỉnh/thành phố/địa danh | Văn bản; 40 nhãn, một số tên có thể chỉ cùng địa điểm nhưng khác cách viết |
| `max` | Nhiệt độ cao nhất ngày | °C |
| `min` | Nhiệt độ thấp nhất ngày | °C |
| `wind` | Tốc độ gió | km/h |
| `wind_d` | Hướng gió | Danh mục hướng như N, NNE, ESE |
| `rain` | Lượng mưa | mm |
| `humidi` | Độ ẩm | % |
| `cloud` | Độ che phủ mây | % |
| `pressure` | Áp suất khí quyển | hPa |
| `date` | Ngày quan sát | YYYY-MM-DD |

## Biến dẫn xuất trong phân tích

| Tên | Công thức | Ghi chú |
|---|---|---|
| `avg_temp` | (`max` + `min`) / 2 | Nhiệt độ trung bình ước tính; không phải cột được đo/lưu trong CSV gốc |
| `region` | Nhóm miền gán theo tên địa danh | Không có trong CSV; nhóm dự án tự gán để xem so sánh Bắc/Trung/Nam |
| `lag_1`, `lag_2`, `lag_7`, `mean_7` | Các giá trị quá khứ của `avg_temp` | Đặc trưng cho mô hình dự báo; các ngày nhuận thiếu vẫn được giữ là khoảng trống |

**Nguồn được ghi trong dự án:** [Vietnam Weather Data trên Kaggle](https://www.kaggle.com/datasets/vanviethieuanh/vietnam-weather-data). Kiểm tra trang nguồn để ghi giấy phép và trích dẫn đúng yêu cầu môn học.
