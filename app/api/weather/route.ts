import { readFile } from "node:fs/promises";
import path from "node:path";
import Papa from "papaparse";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const regionByProvince: Record<string, string> = {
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
};

export async function GET() {
  try {
    const csvPath = path.join(process.cwd(), "data", "raw", "weather.csv");
    const csv = await readFile(csvPath, "utf8");
    const parsed = Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true });
    if (parsed.errors.length) console.warn("CSV parser warning:", parsed.errors[0].message);
    const rows = parsed.data.map((r) => ({
      province: r.province, region: regionByProvince[r.province] ?? "Chưa phân vùng",
      date: r.date, max: Number(r.max), min: Number(r.min), avg: (Number(r.max) + Number(r.min)) / 2,
      rain: Number(r.rain), humidity: Number(r.humidi), wind: Number(r.wind), windDir: r.wind_d,
      cloud: Number(r.cloud), pressure: Number(r.pressure),
    })).filter((r) => r.province && r.date && Number.isFinite(r.avg));
    return NextResponse.json(rows, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Không đọc được data/raw/weather.csv" }, { status: 500 });
  }
}
