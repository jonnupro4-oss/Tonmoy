import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  HardDrive,
  Lock,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type {AppDataState, AppSettings, EncryptedBackupFile} from '../types';
import {
  decryptBackupEnvelope,
  exportDatasetCSV,
  exportEncryptedBackup,
  exportExcelWorkbook,
  parseBackupEnvelope,
} from '../lib/exportUtils';
import {getStorageStats, requestPersistentStorage} from '../lib/db';
import {formatBnDateTime, toBnDigits} from '../lib/format';
import {ConfirmDialog, Field, inputCls, navyBtnCls, primaryBtnCls, secondaryBtnCls, SectionHeader} from './UI';

interface BackupRestoreViewProps {
  data: AppDataState;
  settings: AppSettings;
  onBack?: () => void;
  onRestoreData: (newData: AppDataState, newSettings?: Partial<AppSettings>) => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export const BackupRestoreView: React.FC<BackupRestoreViewProps> = ({
  data,
  settings,
  onBack,
  onRestoreData,
  onUpdateSettings,
}) => {
  const [backupPass, setBackupPass] = useState('');
  const [backupPassConfirm, setBackupPassConfirm] = useState('');
  const [exporting, setExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingEnvelope, setPendingEnvelope] = useState<EncryptedBackupFile | null>(null);
  const [restorePass, setRestorePass] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [decryptedPreview, setDecryptedPreview] = useState<{
    data: AppDataState;
    settings?: Partial<AppSettings>;
    exportedAt: string;
  } | null>(null);

  const [storageInfo, setStorageInfo] = useState<{
    usedBytes: number;
    quotaBytes: number;
    persisted: boolean;
  } | null>(null);

  useEffect(() => {
    void getStorageStats().then(setStorageInfo);
  }, []);

  const totalRecords =
    data.samities.length +
    data.members.length +
    data.savings.length +
    data.loans.length +
    data.installments.length +
    data.payments.length +
    data.tasks.length +
    data.reminders.length;

  const handleExportBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (backupPass.length < 4) {
      setErrorMsg('ব্যাকআপ পাসওয়ার্ড কমপক্ষে ৪ অক্ষর বা সংখ্যার হতে হবে।');
      return;
    }
    if (backupPass !== backupPassConfirm) {
      setErrorMsg('ব্যাকআপ পাসওয়ার্ড দুটি মেলেনি।');
      return;
    }
    setExporting(true);
    try {
      const {filename, exportedAt} = await exportEncryptedBackup(data, settings, backupPass);
      await onUpdateSettings({lastBackupDate: exportedAt});
      setBackupPass('');
      setBackupPassConfirm('');
      setStatusMsg(`নিরাপদ এনক্রিপ্টেড ব্যাকআপ তৈরি হয়েছে: ${filename}`);
    } catch {
      setErrorMsg('ব্যাকআপ তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setExporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    setStatusMsg('');
    setPendingEnvelope(null);
    setDecryptedPreview(null);
    setRestorePass('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const env = parseBackupEnvelope(text);
      setPendingEnvelope(env);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ফাইল পড়া যায়নি।');
    } finally {
      e.target.value = '';
    }
  };

  const handleVerifyRestore = async () => {
    if (!pendingEnvelope) return;
    setErrorMsg('');
    if (!restorePass) {
      setErrorMsg('ব্যাকআপ ফাইলের পাসওয়ার্ড দিন।');
      return;
    }
    setRestoring(true);
    try {
      const decoded = await decryptBackupEnvelope(pendingEnvelope, restorePass);
      setDecryptedPreview(decoded);
      setConfirmOverwrite(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ব্যাকআপ ডিক্রিপ্ট করা যায়নি।');
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmOverwrite = async () => {
    if (!decryptedPreview) return;
    setConfirmOverwrite(false);
    setRestoring(true);
    try {
      await onRestoreData(decryptedPreview.data, decryptedPreview.settings);
      setPendingEnvelope(null);
      setDecryptedPreview(null);
      setRestorePass('');
      setStatusMsg('সকল রেকর্ড সফলভাবে পুনরুদ্ধার করা হয়েছে এবং নতুনভাবে এনক্রিপ্ট করে সংরক্ষণ করা হয়েছে।');
    } catch {
      setErrorMsg('পুনরুদ্ধার সম্পন্ন করা যায়নি।');
    } finally {
      setRestoring(false);
    }
  };

  const handleRequestPersist = async () => {
    const granted = await requestPersistentStorage();
    const stats = await getStorageStats();
    setStorageInfo(stats);
    setStatusMsg(
      granted
        ? 'ব্রাউজার আপনার স্থানীয় ডেটা সুরক্ষিত রাখতে পারসিস্টেন্ট স্টোরেজ অনুমোদন করেছে।'
        : 'এই ব্রাউজারে স্বয়ংক্রিয় পারসিস্টেন্ট অনুমোদন পাওয়া যায়নি। নিয়মিত ব্যাকআপ নিন।',
    );
  };

  const formatMB = (bytes: number) => `${toBnDigits((bytes / (1024 * 1024)).toFixed(2))} MB`;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="ব্যাকআপ ও রিস্টোর"
        subtitle="সকল তথ্য সম্পূর্ণ অফলাইনে নিরাপদে সংরক্ষণ ও পুনরুদ্ধার করুন"
        onBack={onBack}
      />

      {/* Critical Local Data Warning */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 leading-relaxed space-y-1">
          <p className="font-bold text-sm">গুরুত্বপূর্ণ সতর্কতা</p>
          <p>
            এই অ্যাপটি কোনো ক্লাউড সার্ভারে তথ্য রাখে না। আপনার ব্রাউজারের ডেটা মুছে ফেললে (Clear browser data) অথবা অ্যাপ আনইনস্টল করলে ফোনের সকল স্থানীয় রেকর্ড স্থায়ীভাবে মুছে যেতে পারে। তাই সপ্তাহে অন্তত একবার নিরাপদ এনক্রিপ্টেড ব্যাকআপ ফাইল ডাউনলোড করে রাখুন।
          </p>
        </div>
      </div>

      {/* Last Backup Status */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-slate-500">সর্বশেষ ব্যাকআপের তারিখ</p>
          <p className="text-base font-bold text-[#0c2340] mt-1">
            {formatBnDateTime(settings.lastBackupDate)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            মোট সংরক্ষিত রেকর্ড: {toBnDigits(totalRecords)}টি
          </p>
        </div>
        <div className="sm:text-right flex flex-col sm:items-end justify-center gap-2">
          {storageInfo && (
            <p className="text-xs text-slate-600">
              <HardDrive className="w-3.5 h-3.5 inline mr-1 -mt-0.5 text-teal-600" />
              ব্যবহৃত স্টোরেজ: {formatMB(storageInfo.usedBytes)} ·{' '}
              {storageInfo.persisted ? 'সুরক্ষিত (Persisted)' : 'সাধারণ'}
            </p>
          )}
          {!storageInfo?.persisted && (
            <button
              type="button"
              onClick={handleRequestPersist}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-[#0c2340] hover:bg-slate-50 cursor-pointer"
            >
              স্টোরেজ সুরক্ষা অনুরোধ করুন
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <p className="text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-xl p-3.5">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3.5">
          {errorMsg}
        </p>
      )}

      {/* Encrypted Backup Export */}
      <form onSubmit={handleExportBackup} className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#f0f5fc] text-[#0c2340] flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#0c2340]">নিরাপদ এনক্রিপ্টেড ব্যাকআপ ডাউনলোড</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              সকল সমিতি, সদস্য, সঞ্চয়, ঋণ, কিস্তি, পেমেন্ট, কাজ ও রিমাইন্ডার পাসওয়ার্ড-সুরক্ষিত AES-256 ফাইলে সংরক্ষিত হবে।
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="ব্যাকআপ পাসওয়ার্ড" required hint="রিস্টোর করতে এটি মনে রাখা জরুরি।">
            <input
              type="password"
              value={backupPass}
              onChange={(e) => setBackupPass(e.target.value)}
              placeholder="কমপক্ষে ৪ অক্ষর"
              className={inputCls}
            />
          </Field>
          <Field label="পাসওয়ার্ড পুনরায় লিখুন" required>
            <input
              type="password"
              value={backupPassConfirm}
              onChange={(e) => setBackupPassConfirm(e.target.value)}
              placeholder="একই পাসওয়ার্ড দিন"
              className={inputCls}
            />
          </Field>
        </div>
        <button type="submit" disabled={exporting} className={`w-full sm:w-auto ${primaryBtnCls}`}>
          <Download className="w-4 h-4" />
          <span>{exporting ? 'তৈরি হচ্ছে...' : 'এনক্রিপ্টেড ব্যাকআপ (.seba.json)'}</span>
        </button>
      </form>

      {/* Restore Backup */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Upload className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#0c2340]">ব্যাকআপ থেকে পুনরুদ্ধার (Restore)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              পূর্বে সংরক্ষিত `.seba.json` ফাইল নির্বাচন করুন। প্রতিস্থাপনের আগে নিশ্চিতকরণ চাওয়া হবে।
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`w-full sm:w-auto ${secondaryBtnCls}`}
        >
          <Upload className="w-4 h-4 text-teal-600" />
          <span>ব্যাকআপ ফাইল নির্বাচন করুন</span>
        </button>

        {pendingEnvelope && (
          <div className="p-4 rounded-xl bg-[#f0f5fc] border border-slate-200 space-y-3">
            <div className="text-xs text-slate-700 space-y-1">
              <p className="font-bold text-[#0c2340]">
                ফাইল পাওয়া গেছে · {formatBnDateTime(pendingEnvelope.exportedAt)}
              </p>
              <p className="tabular-nums">
                সমিতি {toBnDigits(pendingEnvelope.counts.samities)} · সদস্য {toBnDigits(pendingEnvelope.counts.members)} · সঞ্চয় {toBnDigits(pendingEnvelope.counts.savings)} · ঋণ {toBnDigits(pendingEnvelope.counts.loans)} · পেমেন্ট {toBnDigits(pendingEnvelope.counts.payments)}
              </p>
            </div>
            <Field label="এই ব্যাকআপ ফাইলের পাসওয়ার্ড দিন">
              <input
                type="password"
                value={restorePass}
                onChange={(e) => setRestorePass(e.target.value)}
                placeholder="ব্যাকআপ তৈরির সময় দেওয়া পাসওয়ার্ড"
                className={inputCls}
              />
            </Field>
            <button
              type="button"
              disabled={restoring}
              onClick={handleVerifyRestore}
              className={`w-full sm:w-auto ${navyBtnCls}`}
            >
              {restoring ? 'যাচাই হচ্ছে...' : 'যাচাই করে পুনরুদ্ধার করুন'}
            </button>
          </div>
        )}
      </section>

      {/* Spreadsheet Export Shortcuts */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
        <h3 className="text-base font-bold text-[#0c2340]">CSV ও Excel এক্সপোর্ট</h3>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => exportExcelWorkbook(data)}
            className={navyBtnCls}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>সম্পূর্ণ Excel (.xls)</span>
          </button>
          <button
            type="button"
            onClick={() => exportDatasetCSV(data, 'members')}
            className={secondaryBtnCls}
          >
            সদস্য CSV
          </button>
          <button
            type="button"
            onClick={() => exportDatasetCSV(data, 'loans')}
            className={secondaryBtnCls}
          >
            ঋণ CSV
          </button>
          <button
            type="button"
            onClick={() => exportDatasetCSV(data, 'payments')}
            className={secondaryBtnCls}
          >
            পেমেন্ট CSV
          </button>
        </div>
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>CSV/Excel ফাইলগুলো এনক্রিপ্টেড নয়—ডাউনলোডের পর নিরাপদ স্থানে রাখুন।</span>
        </p>
      </section>

      <ConfirmDialog
        open={confirmOverwrite}
        danger
        title="বর্তমান তথ্য প্রতিস্থাপন করবেন?"
        message={`এই ব্যাকআপে ${toBnDigits(decryptedPreview?.data.members.length ?? 0)} জন সদস্য, ${toBnDigits(decryptedPreview?.data.loans.length ?? 0)}টি ঋণ ও ${toBnDigits(decryptedPreview?.data.payments.length ?? 0)}টি পেমেন্ট রয়েছে। পুনরুদ্ধার করলে ফোনের বর্তমান সকল রেকর্ড এগুলো দিয়ে প্রতিস্থাপিত হবে।`}
        confirmLabel="হ্যাঁ, পুনরুদ্ধার করুন"
        onCancel={() => {
          setConfirmOverwrite(false);
          setDecryptedPreview(null);
        }}
        onConfirm={handleConfirmOverwrite}
      />
    </div>
  );
};
