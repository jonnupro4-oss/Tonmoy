import type {AppDataState, AppSettings, EncryptedBackupFile} from '../types';
import {decryptJsonWithPassword, encryptJsonWithPassword} from './crypto';
import {csvCell, escapeXml, todayISO} from './format';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportEncryptedBackup(
  data: AppDataState,
  settings: AppSettings,
  passphrase: string,
): Promise<{filename: string; exportedAt: string}> {
  const exportedAt = new Date().toISOString();
  const payload = {data, settings, exportedAt};
  const encrypted = await encryptJsonWithPassword(payload, passphrase);

  const backup: EncryptedBackupFile = {
    app: 'SEBA_FIELD_MANAGER_OFFLINE',
    formatVersion: 1,
    exportedAt,
    ...encrypted,
    counts: {
      samities: data.samities.length,
      members: data.members.length,
      savings: data.savings.length,
      loans: data.loans.length,
      installments: data.installments.length,
      payments: data.payments.length,
      tasks: data.tasks.length,
      reminders: data.reminders.length,
    },
  };

  const filename = `seba-backup-${todayISO()}.seba.json`;
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, filename);
  return {filename, exportedAt};
}

export function parseBackupEnvelope(rawText: string): EncryptedBackupFile {
  const parsed = JSON.parse(rawText) as Partial<EncryptedBackupFile>;
  if (
    parsed.app !== 'SEBA_FIELD_MANAGER_OFFLINE' ||
    parsed.formatVersion !== 1 ||
    !parsed.salt ||
    !parsed.iv ||
    !parsed.ct
  ) {
    throw new Error('এটি একটি বৈধ SEBA এনক্রিপ্টেড ব্যাকআপ ফাইল নয়।');
  }
  return parsed as EncryptedBackupFile;
}

export async function decryptBackupEnvelope(
  envelope: EncryptedBackupFile,
  passphrase: string,
): Promise<{data: AppDataState; settings?: Partial<AppSettings>; exportedAt: string}> {
  try {
    const result = await decryptJsonWithPassword<{
      data: AppDataState;
      settings?: Partial<AppSettings>;
      exportedAt: string;
    }>(envelope, passphrase);
    if (!result?.data || !Array.isArray(result.data.members)) {
      throw new Error('ব্যাকআপ কাঠামো সঠিক নয়।');
    }
    return result;
  } catch {
    throw new Error('ব্যাকআপ পাসওয়ার্ড ভুল অথবা ফাইলটি ক্ষতিগ্রস্ত হয়েছে।');
  }
}

function buildRowsForExport(data: AppDataState) {
  const samityById = new Map(data.samities.map((s) => [s.id, s]));
  const memberById = new Map(data.members.map((m) => [m.id, m]));

  const samityRows = data.samities.map((s) => [
    s.code, s.name, s.village, s.meetingDay, s.meetingTime, s.leaderName, s.leaderPhone, s.notes,
  ]);
  const memberRows = data.members.map((m) => [
    m.memberNo,
    m.name,
    m.guardianName,
    m.phone,
    m.nid,
    samityById.get(m.samityId)?.name ?? '',
    m.joinDate,
    m.status === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়',
    m.nomineeName,
    m.address,
  ]);
  const savingsRows = data.savings.map((t) => [
    t.date,
    memberById.get(t.memberId)?.name ?? '',
    samityById.get(t.samityId)?.name ?? '',
    t.type === 'deposit' ? 'জমা' : 'উত্তোলন',
    t.amount,
    t.note,
  ]);
  const loanRows = data.loans.map((l) => [
    l.loanNo,
    memberById.get(l.memberId)?.name ?? '',
    samityById.get(l.samityId)?.name ?? '',
    l.disburseDate,
    l.principal,
    l.profitRate,
    l.method === 'flat' ? 'সমান হার' : 'ক্রমহ্রাসমান',
    l.frequency === 'weekly' ? 'সাপ্তাহিক' : l.frequency === 'biweekly' ? 'পাক্ষিক' : 'মাসিক',
    l.totalInstallments,
    l.profitAmount,
    l.totalPayable,
    l.installmentAmount,
    l.status === 'closed' ? 'সম্পন্ন' : l.status === 'overdue' ? 'বকেয়া' : 'চলমান',
    l.purpose,
  ]);
  const paymentRows = data.payments.map((p) => [
    p.receiptNo,
    p.date,
    memberById.get(p.memberId)?.name ?? '',
    samityById.get(p.samityId)?.name ?? '',
    p.category === 'installment'
      ? 'কিস্তি আদায়'
      : p.category === 'savings_deposit'
        ? 'সঞ্চয় জমা'
        : p.category === 'savings_withdrawal'
          ? 'সঞ্চয় উত্তোলন'
          : 'ফি',
    p.amount,
    p.note,
  ]);

  return {samityRows, memberRows, savingsRows, loanRows, paymentRows};
}

export function exportDatasetCSV(
  data: AppDataState,
  dataset: 'members' | 'samities' | 'savings' | 'loans' | 'payments',
): void {
  const rows = buildRowsForExport(data);
  let headers: string[] = [];
  let body: Array<Array<string | number>> = [];
  let prefix = dataset;

  switch (dataset) {
    case 'samities':
      headers = ['কোড', 'সমিতির নাম', 'গ্রাম/এলাকা', 'সভার দিন', 'সময়', 'সভাপতি', 'মোবাইল', 'নোট'];
      body = rows.samityRows;
      break;
    case 'members':
      headers = ['সদস্য নং', 'নাম', 'অভিভাবক', 'মোবাইল', 'এনআইডি', 'সমিতি', 'যোগদানের তারিখ', 'অবস্থা', 'নমিনি', 'ঠিকানা'];
      body = rows.memberRows;
      break;
    case 'savings':
      headers = ['তারিখ', 'সদস্য', 'সমিতি', 'ধরন', 'পরিমাণ (৳)', 'মন্তব্য'];
      body = rows.savingsRows;
      break;
    case 'loans':
      headers = ['ঋণ নং', 'সদস্য', 'সমিতি', 'বিতরণের তারিখ', 'আসল (৳)', 'হার (%)', 'পদ্ধতি', 'কিস্তির ধরন', 'কিস্তি সংখ্যা', 'মুনাফা (৳)', 'মোট পরিশোধযোগ্য (৳)', 'কিস্তির পরিমাণ (৳)', 'অবস্থা', 'উদ্দেশ্য'];
      body = rows.loanRows;
      break;
    case 'payments':
      headers = ['রসিদ নং', 'তারিখ', 'সদস্য', 'সমিতি', 'বিবরণ', 'পরিমাণ (৳)', 'মন্তব্য'];
      body = rows.paymentRows;
      break;
  }

  const csvLines = [
    headers.map(csvCell).join(','),
    ...body.map((r) => r.map(csvCell).join(',')),
  ];
  // UTF-8 BOM guarantees Excel renders Bengali text properly
  const blob = new Blob([`\uFEFF${csvLines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, `seba-${prefix}-${todayISO()}.csv`);
}

function sheetXml(name: string, headers: string[], rows: Array<Array<string | number>>): string {
  const safeSheet = escapeXml(name.slice(0, 31));
  const toRow = (cells: Array<string | number>, isHeader = false) => {
    const style = isHeader ? ' ss:StyleID="hdr"' : '';
    const cellsXml = cells
      .map((val) => {
        const isNum = !isHeader && typeof val === 'number' && Number.isFinite(val);
        const type = isNum ? 'Number' : 'String';
        const raw = isNum ? String(val) : escapeXml(val);
        return `<Cell${style}><Data ss:Type="${type}">${raw}</Data></Cell>`;
      })
      .join('');
    return `<Row>${cellsXml}</Row>`;
  };
  return `<Worksheet ss:Name="${safeSheet}"><Table>${toRow(headers, true)}${rows.map((r) => toRow(r, false)).join('')}</Table></Worksheet>`;
}

export function exportExcelWorkbook(data: AppDataState): void {
  const {samityRows, memberRows, savingsRows, loanRows, paymentRows} = buildRowsForExport(data);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="hdr">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0C2340" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  ${sheetXml('সমিতি', ['কোড', 'নাম', 'গ্রাম', 'সভার দিন', 'সময়', 'সভাপতি', 'মোবাইল', 'নোট'], samityRows)}
  ${sheetXml('সদস্য', ['সদস্য নং', 'নাম', 'অভিভাবক', 'মোবাইল', 'এনআইডি', 'সমিতি', 'যোগদান', 'অবস্থা', 'নমিনি', 'ঠিকানা'], memberRows)}
  ${sheetXml('সঞ্চয়', ['তারিখ', 'সদস্য', 'সমিতি', 'ধরন', 'পরিমাণ', 'মন্তব্য'], savingsRows)}
  ${sheetXml('ঋণ', ['ঋণ নং', 'সদস্য', 'সমিতি', 'তারিখ', 'আসল', 'হার %', 'পদ্ধতি', 'ধরন', 'সংখ্যা', 'মুনাফা', 'মোট', 'কিস্তি', 'অবস্থা', 'উদ্দেশ্য'], loanRows)}
  ${sheetXml('আদায় ইতিহাস', ['রসিদ নং', 'তারিখ', 'সদস্য', 'সমিতি', 'বিবরণ', 'পরিমাণ', 'মন্তব্য'], paymentRows)}
</Workbook>`;

  const blob = new Blob([`\uFEFF${xml}`], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(blob, `seba-full-report-${todayISO()}.xls`);
}
