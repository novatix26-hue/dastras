import { ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// تاریخ کو خوبصورت اردو الفاظ میں تبدیل کریں
export function formatUrduDate(dateString?: string | null): string {
  if (!dateString) return "حال ہی میں";
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "حال ہی میں";

    const monthsUrdu = [
      "جنوری", "فروری", "مارچ", "اپریل", "مئی", "جون",
      "جولائی", "اگست", "ستمبر", "اکتوبر", "نومبر", "دسمبر"
    ];

    const day = d.getDate();
    const month = monthsUrdu[d.getMonth()];
    const year = d.getFullYear();

    return `${day} ${month} ${year}`;
  } catch {
    return "حال ہی میں";
  }
}

// انگریزی ہندسوں کو اردو ہندسوں میں تبدیل کریں (اختیاری)
export function toUrduDigits(num: number | string): string {
  const urduDigits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(num).replace(/[0-9]/g, (w) => urduDigits[+w]);
}

// عنوان سے سلگ تیار کریں
export function generateSlug(title: string): string {
  const clean = title
    .trim()
    .toLowerCase()
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 80);
  return `${clean}-${Date.now().toString().slice(-4)}`;
}

// متن سے مکمل اور صاف مختصر اقتباس بنائیں (بغیر ادھورے ... کے)
export function cleanUrduSnippet(text?: string | null, maxLen = 160): string {
  if (!text) return "";
  const cleaned = text.replace(/\s+/g, " ").replace(/\.{2,}$|…$/g, "").trim();
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) {
    return /[۔.؟!]$/.test(cleaned) ? cleaned : `${cleaned}۔`;
  }
  const slice = cleaned.slice(0, maxLen);
  const lastPeriod = Math.max(slice.lastIndexOf("۔"), slice.lastIndexOf("."));
  if (lastPeriod > maxLen * 0.45) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(" ");
  const safe = (lastSpace > maxLen * 0.5 ? slice.slice(0, lastSpace) : slice).trim();
  return /[۔.؟!]$/.test(safe) ? safe : `${safe}۔`;
}
