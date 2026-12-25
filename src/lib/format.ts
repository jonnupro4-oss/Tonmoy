const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatBDT(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(Math.round(showDecimals ? safe * 100 : safe) / (showDecimals ? 100 : 1));
  return `৳${toBnDigits(formatted)}`;
}

const BN_MONTHS = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];

const BN_WEEKDAYS = [
  'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার',
];

export const MEETING_DAYS = [
  'শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার',
];

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function currentTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function parseLocalDate(iso: string): Date | null {
  if (!iso) return null;
  const datePart = iso.slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function formatBnDate(iso?: string): string {
  if (!iso) return '—';
  const d = parseLocalDate(iso);
  if (!d || Number.isNaN(d.getTime())) return iso;
  return `${toBnDigits(d.getDate())} ${BN_MONTHS[d.getMonth()]} ${toBnDigits(d.getFullYear())}`;
}

export function formatBnDateTime(iso?: string): string {
  if (!iso) return 'এখনও করা হয়নি';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const h = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const period = h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 19 ? 'বিকাল' : 'রাত';
  const h12 = h % 12 || 12;
  return `${toBnDigits(d.getDate())} ${BN_MONTHS[d.getMonth()]} ${toBnDigits(d.getFullYear())}, ${period} ${toBnDigits(h12)}:${toBnDigits(min)}`;
}

export function formatBnWeekday(iso: string): string {
  const d = parseLocalDate(iso);
  if (!d) return '';
  return BN_WEEKDAYS[d.getDay()] ?? '';
}

export function formatBnMonthYear(year: number, monthIndex: number): string {
  return `${BN_MONTHS[monthIndex] ?? ''} ${toBnDigits(year)}`;
}

export function generateId(prefix: string): string {
  const rand = crypto.getRandomValues(new Uint32Array(2));
  const suffix = `${Date.now().toString(36)}-${rand[0].toString(36)}${rand[1].toString(36)}`;
  return `${prefix}_${suffix}`;
}

export function generateReceiptNo(): string {
  const d = new Date();
  const y = String(d.getFullYear()).slice(-2);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rand = crypto.getRandomValues(new Uint16Array(1))[0] % 9000 + 1000;
  return `SB-${y}${m}${day}-${rand}`;
}

export function frequencyLabel(freq: string): string {
  if (freq === 'weekly') return 'সাপ্তাহিক';
  if (freq === 'biweekly') return 'পাক্ষিক';
  return 'মাসিক';
}

export function profitMethodLabel(method: string): string {
  return method === 'flat' ? 'সমান হার (ফ্ল্যাট)' : 'ক্রমহ্রাসমান';
}

export function installmentStatusLabel(status: string): string {
  if (status === 'paid') return 'পরিশোধিত';
  if (status === 'partial') return 'আংশিক পরিশোধ';
  if (status === 'overdue') return 'বকেয়া';
  return 'অপেক্ষমাণ';
}

export function loanStatusLabel(status: string): string {
  if (status === 'closed') return 'সম্পন্ন';
  if (status === 'overdue') return 'খেলাপি/বকেয়া';
  return 'চলমান';
}

export function priorityLabel(priority: string): string {
  if (priority === 'high') return 'জরুরি';
  if (priority === 'medium') return 'মাঝারি';
  return 'সাধারণ';
}

export function reminderCategoryLabel(cat: string): string {
  switch (cat) {
    case 'installment': return 'কিস্তি';
    case 'meeting': return 'সমিতি সভা';
    case 'savings': return 'সঞ্চয়';
    case 'task': return 'কাজ';
    case 'backup': return 'ব্যাকআপ';
    default: return 'অন্যান্য';
  }
}

export function csvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Mitigate spreadsheet formula injection when opened in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function escapeXml(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
