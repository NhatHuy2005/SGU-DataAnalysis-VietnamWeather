# Phân Tích Dữ Liệu Khí Tượng Lịch Sử, Phân Vùng Khí Hậu Và Dự Báo Nhiệt Độ Tại Việt Nam

Đồ án môn học **Phân tích dữ liệu** – Xây dựng, so sánh và giải thích một pipeline phân tích dữ liệu đa phương pháp có khả năng tái lập.

## Thành viên nhóm
| STT | Họ và tên | MSSV | Vai trò chính |
| :--- | :--- | :--- | :--- |
| 1 | Trịnh Minh Hậu | 3123410102 | EDA, Tiền xử lý & Trực quan hóa khí tượng |
| 2 | Nguyễn Trần Nhật Huy | 3123410126 | Phân cụm đặc trưng khí hậu vùng miền |
| 3 | Bùi Huy Khải | 3123410145 | Mô hình chuỗi thời gian & Dự báo nhiệt độ |

---

## 1. Tổng quan đề tài & Câu hỏi nghiên cứu
Đề tài tập trung giải quyết 3 bài toán chính từ dữ liệu khí tượng lịch sử Việt Nam:
1. **Phân tích khám phá (EDA):** Khảo sát quy luật biến thiên nhiệt độ, lượng mưa, độ ẩm, gió theo mùa và đối chiếu sự khác biệt giữa 3 miền Bắc – Trung – Nam.
2. **Phân cụm vi khí hậu (Clustering):** Phân nhóm các tỉnh/thành phố thành các vùng vi khí hậu đặc trưng bằng **K-Means** và **Hierarchical Clustering**, đánh giá qua *Elbow* và *Silhouette Score*.
3. **Dự báo nhiệt độ ngày tiếp theo (Forecasting):** Xây dựng mô hình dự báo nhiệt độ trung bình ngày $(t+1)$, đối chiếu **Baseline** (*Naive Forecast*, *Moving Average 7 ngày*) với **Ridge Regression**, **Random Forest** và **XGBoost Regressor** qua các độ đo `MAE`, `RMSE`, $R^2$.

---

## 2. Thông tin bộ dữ liệu
* **Nguồn:** Daily Weather Data for Vietnamese Provinces (Kaggle).
* **Quy mô tệp `df_weather.csv`:** 181,960 dòng quan sát × 10 thuộc tính (40 tỉnh/thành phố, giai đoạn 2009–2021).
* **Các trường dữ liệu chính:** `province`, `date`, `max`, `min`, `wind`, `wind_d`, `rain`, `humidi`, `cloud`, `pressure`.

---

## 3. Hướng dẫn cài đặt & Tái lập kết quả
1. **Clone repository:**
   ```bash
   git clone [https://github.com/NhatHuy2005/SGU-DataAnalysis-VietnamWeather.git]
   cd vietnam-weather-analysis-forecasting