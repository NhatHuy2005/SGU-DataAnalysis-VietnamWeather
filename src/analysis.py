"""Reusable analysis helpers for the original Vietnam weather dataset."""
from __future__ import annotations

from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.cluster import AgglomerativeClustering, KMeans
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score, silhouette_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "raw" / "weather.csv"
RAW_COLUMNS = ["province", "date", "max", "min", "wind", "wind_d", "rain", "humidi", "cloud", "pressure"]
CLIMATE_FEATURES = ["avg_temp", "max", "min", "wind", "rain", "humidi", "cloud", "pressure"]
TARGET = "avg_temp"
REGION_BY_PROVINCE = {
    "Bac Lieu":"Miền Nam", "Ben Tre":"Miền Nam", "Bien Hoa":"Miền Nam", "Ca Mau":"Miền Nam",
    "Can Tho":"Miền Nam", "Chau Doc":"Miền Nam", "Ho Chi Minh City":"Miền Nam", "Long Xuyen":"Miền Nam",
    "My Tho":"Miền Nam", "Rach Gia":"Miền Nam", "Soc Trang":"Miền Nam", "Tan An":"Miền Nam",
    "Tra Vinh":"Miền Nam", "Vinh Long":"Miền Nam", "Vung Tau":"Miền Nam",
    "Buon Me Thuot":"Miền Trung", "Cam Ranh":"Miền Trung", "Da Lat":"Miền Trung", "Hue":"Miền Trung",
    "Nha Trang":"Miền Trung", "Phan Rang":"Miền Trung", "Phan Thiet":"Miền Trung", "Play Cu":"Miền Trung",
    "Qui Nhon":"Miền Trung", "Tam Ky":"Miền Trung", "Thanh Hoa":"Miền Trung", "Tuy Hoa":"Miền Trung", "Vinh":"Miền Trung",
    "Cam Pha":"Miền Bắc", "Ha Noi":"Miền Bắc", "Hanoi":"Miền Bắc", "Hai Duong":"Miền Bắc",
    "Hai Phong":"Miền Bắc", "Hoa Binh":"Miền Bắc", "Hong Gai":"Miền Bắc", "Nam Dinh":"Miền Bắc",
    "Thai Nguyen":"Miền Bắc", "Uong Bi":"Miền Bắc", "Viet Tri":"Miền Bắc", "Yen Bai":"Miền Bắc",
}

def load_weather(path: str | Path = DATA_PATH) -> pd.DataFrame:
    """Load original 10-column CSV and add derived average temperature."""
    df = pd.read_csv(path)
    missing = set(RAW_COLUMNS).difference(df.columns)
    if missing:
        raise ValueError(f"Thiếu cột bắt buộc trong weather.csv: {', '.join(sorted(missing))}")
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    for col in ["max", "min", "wind", "rain", "humidi", "cloud", "pressure"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    df[TARGET] = (df["max"] + df["min"]) / 2
    df["region"] = df["province"].map(REGION_BY_PROVINCE).fillna("Chưa phân vùng")
    return df.sort_values(["province", "date"]).reset_index(drop=True)

def climate_summary(df: pd.DataFrame) -> pd.DataFrame:
    return df.groupby(["province", "region"], as_index=False)[CLIMATE_FEATURES].mean()

def cluster_provinces(df: pd.DataFrame, k: int = 4):
    summary = climate_summary(df)
    cols = ["avg_temp", "rain", "humidi", "wind", "cloud", "pressure"]
    x = StandardScaler().fit_transform(summary[cols])
    k = min(max(2, int(k)), len(summary)-1)
    km = KMeans(n_clusters=k, n_init=20, random_state=42).fit(x)
    summary["K-Means"] = km.labels_ + 1
    summary["Hierarchical"] = AgglomerativeClustering(n_clusters=k, linkage="ward").fit_predict(x) + 1
    return summary, float(silhouette_score(x, km.labels_))

def make_supervised(df: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for province, group in df.groupby("province", sort=False):
        g = group.sort_values("date").set_index("date").asfreq("D")
        y = g[TARGET]
        for lag in (1, 2, 7):
            g[f"lag_{lag}"] = y.shift(lag)
        g["mean_7"] = y.shift(1).rolling(7).mean()
        g["month_sin"] = np.sin(2*np.pi*g.index.month/12)
        g["month_cos"] = np.cos(2*np.pi*g.index.month/12)
        g["target"] = y
        rows.append(g.dropna(subset=["lag_7", "mean_7", "target"]))
    return pd.concat(rows).rename_axis("date").reset_index()

def evaluate_forecasts(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Compare one-step forecasts with chronological 80/20 split per location."""
    data = make_supervised(df)
    feature_cols = ["lag_1", "lag_2", "lag_7", "mean_7", "month_sin", "month_cos"]
    outputs = []
    model_names = ["Naive (t-1)", "Moving average (7 ngày)", "ARIMA(1,0,0)", "Ridge", "Random Forest"]
    pooled = {name: [[], []] for name in model_names}
    for province, g in data.groupby("province", sort=False):
        g = g.sort_values("date")
        cut = int(len(g)*0.8)
        train, test = g.iloc[:cut], g.iloc[cut:]
        if len(train) < 20 or test.empty: continue
        actual = test.target.to_numpy()
        predictions = {"Naive (t-1)": test.lag_1.to_numpy(), "Moving average (7 ngày)": test.mean_7.to_numpy()}
        ar_x = np.column_stack([np.ones(len(train)), train.lag_1.to_numpy()])
        ar_coef = np.linalg.lstsq(ar_x, train.target.to_numpy(), rcond=None)[0]
        predictions["ARIMA(1,0,0)"] = ar_coef[0] + ar_coef[1] * test.lag_1.to_numpy()
        ridge = make_pipeline(StandardScaler(), Ridge(alpha=1.0)).fit(train[feature_cols], train.target)
        predictions["Ridge"] = ridge.predict(test[feature_cols])
        forest = RandomForestRegressor(n_estimators=120, min_samples_leaf=2, random_state=42, n_jobs=-1)
        forest.fit(train[feature_cols], train.target)
        predictions["Random Forest"] = forest.predict(test[feature_cols])
        for model, pred in predictions.items():
            pooled[model][0].extend(actual.tolist()); pooled[model][1].extend(np.asarray(pred).tolist())
            outputs.append({"province": province, "model": model,
                "MAE": mean_absolute_error(actual, pred), "RMSE": mean_squared_error(actual, pred)**0.5,
                "R2": r2_score(actual, pred) if len(actual)>1 else np.nan, "n_test": len(actual)})
    per_location = pd.DataFrame(outputs)
    aggregate = pd.DataFrame([{"model": model, "MAE": mean_absolute_error(pair[0], pair[1]),
        "RMSE": mean_squared_error(pair[0], pair[1])**0.5,
        "R2 (trung bình địa phương)": per_location.loc[per_location.model.eq(model), "R2"].mean(),
        "Số điểm test": len(pair[0])} for model, pair in pooled.items()])
    return aggregate.sort_values("MAE"), per_location

def forecast_next_day(df: pd.DataFrame, province: str, model_name: str = "Random Forest") -> tuple[pd.Timestamp, float]:
    g = df[df["province"] == province].sort_values("date")
    sup = make_supervised(g)
    if len(g) < 10 or sup.empty: raise ValueError("Không đủ dữ liệu liên tục để dự báo cho địa phương này.")
    features = ["lag_1", "lag_2", "lag_7", "mean_7", "month_sin", "month_cos"]
    last = sup.iloc[[-1]]
    if model_name.startswith("Ridge"):
        model = make_pipeline(StandardScaler(), Ridge(alpha=1.0))
    else:
        model = RandomForestRegressor(n_estimators=120, min_samples_leaf=2, random_state=42, n_jobs=-1)
    model.fit(sup[features], sup.target)
    return pd.Timestamp(g.date.max()) + pd.Timedelta(days=1), float(model.predict(last[features])[0])
