import React, {useState} from 'react';
import {KeyRound, Lock, ShieldCheck} from 'lucide-react';
import type {AppSettings, ProfitMethod, SecurityMeta} from '../types';
import {createSecurityMeta, verifyPinAndDeriveKey} from '../lib/crypto';
import {toBnDigits} from '../lib/format';
import {Field, inputCls, navyBtnCls, primaryBtnCls, SectionHeader, selectCls} from './UI';

interface SecuritySettingsViewProps {
  settings: AppSettings;
  securityMeta: SecurityMeta;
  onBack?: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onChangePinAndReencrypt: (newMeta: SecurityMeta, newKey: CryptoKey) => Promise<void>;
  onLockNow: () => void;
}

export const SecuritySettingsView: React.FC<SecuritySettingsViewProps> = ({
  settings,
  securityMeta,
  onBack,
  onUpdateSettings,
  onChangePinAndReencrypt,
  onLockNow,
}) => {
  const [officerName, setOfficerName] = useState(settings.fieldOfficerName);
  const [branchName, setBranchName] = useState(settings.branchName);
  const [defaultRate, setDefaultRate] = useState(String(settings.defaultProfitRate));
  const [defaultMethod, setDefaultMethod] = useState<ProfitMethod>(settings.defaultMethod);
  const [autoLockMinutes, setAutoLockMinutes] = useState(String(settings.autoLockMinutes));
  const [savedMsg, setSavedMsg] = useState('');

  // Change PIN form
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [pinError, setPinError] = useState('');
  const [changingPin, setChangingPin] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({
      fieldOfficerName: officerName.trim() || 'ফিল্ড ম্যানেজার',
      branchName: branchName.trim() || 'ব্যক্তিগত শাখা',
      defaultProfitRate: Math.max(0, Number(defaultRate) || 12.5),
      defaultMethod,
      autoLockMinutes: Number(autoLockMinutes) || 0,
    });
    setSavedMsg('সেটিংস স্থানীয়ভাবে সংরক্ষিত হয়েছে।');
    window.setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    setPinMsg('');

    if (!/^\d{4}$|^\d{6}$/.test(newPin)) {
      setPinError('নতুন পিন অবশ্যই ৪ অথবা ৬ সংখ্যার হতে হবে।');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('নতুন পিন দুটি মেলেনি।');
      return;
    }

    setChangingPin(true);
    try {
      const okKey = await verifyPinAndDeriveKey(oldPin, securityMeta);
      if (!okKey) {
        setPinError('বর্তমান পিনটি সঠিক নয়।');
        setChangingPin(false);
        return;
      }
      const {meta, key} = await createSecurityMeta(newPin);
      await onChangePinAndReencrypt(meta, key);
      setOldPin('');
      setNewPin('');
      setConfirmPin('');
      setPinMsg('পিন পরিবর্তন হয়েছে এবং সকল স্থানীয় রেকর্ড নতুন কী দিয়ে পুনরায় এনক্রিপ্ট করা হয়েছে।');
    } catch {
      setPinError('পিন পরিবর্তন করতে সমস্যা হয়েছে।');
    } finally {
      setChangingPin(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="নিরাপত্তা ও সেটিংস"
        subtitle="পিন লক, অটো-লক সময় এবং ব্যক্তিগত কনফিগারেশন"
        onBack={onBack}
        action={
          <button type="button" onClick={onLockNow} className={navyBtnCls}>
            <Lock className="w-4 h-4" />
            <span>এখনই লক করুন</span>
          </button>
        }
      />

      <div className="bg-[#f0f5fc] border border-slate-200 rounded-2xl p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-700 leading-relaxed">
          এই অ্যাপে কোনো সার্ভার বা ক্লাউড অ্যাকাউন্ট নেই। আপনার পিন কখনো প্লেইনটেক্সটে সংরক্ষিত হয় না এবং সকল তথ্য ব্রাউজারের Web Crypto API (PBKDF2 + AES-256-GCM) দিয়ে এই ফোনেই এনক্রিপ্ট থাকে। এটি ব্যক্তিগত ডিভাইস-লেভেল সুরক্ষা; সার্ভার-লেভেল অথেনটিকেশন বা হার্ডওয়্যার সিকিউরিটি দাবি করা হয় না।
        </p>
      </div>

      {/* General Settings */}
      <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <h3 className="text-base font-bold text-[#0c2340]">ব্যক্তিগত ও অটো-লক সেটিংস</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="আপনার নাম">
            <input
              type="text"
              value={officerName}
              onChange={(e) => setOfficerName(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="শাখা / এলাকার নাম">
            <input
              type="text"
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              className={inputCls}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="নিষ্ক্রিয় থাকলে অটো-লক">
            <select
              value={autoLockMinutes}
              onChange={(e) => setAutoLockMinutes(e.target.value)}
              className={selectCls}
            >
              <option value="1">{toBnDigits(1)} মিনিট পর</option>
              <option value="2">{toBnDigits(2)} মিনিট পর</option>
              <option value="5">{toBnDigits(5)} মিনিট পর</option>
              <option value="10">{toBnDigits(10)} মিনিট পর</option>
              <option value="15">{toBnDigits(15)} মিনিট পর</option>
              <option value="30">{toBnDigits(30)} মিনিট পর</option>
              <option value="0">বন্ধ (শুধু ম্যানুয়াল)</option>
            </select>
          </Field>
          <Field label="ডিফল্ট মুনাফার হার (%)">
            <input
              type="number"
              step="0.1"
              min="0"
              value={defaultRate}
              onChange={(e) => setDefaultRate(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="ডিফল্ট হিসাব পদ্ধতি">
            <select
              value={defaultMethod}
              onChange={(e) => setDefaultMethod(e.target.value as ProfitMethod)}
              className={selectCls}
            >
              <option value="flat">সমান হার (ফ্ল্যাট)</option>
              <option value="reducing">ক্রমহ্রাসমান</option>
            </select>
          </Field>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" className={primaryBtnCls}>
            সেটিংস সংরক্ষণ করুন
          </button>
          {savedMsg && <span className="text-xs font-medium text-teal-700">{savedMsg}</span>}
        </div>
      </form>

      {/* Change PIN */}
      <form onSubmit={handleChangePin} className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-[#0c2340]" />
          <h3 className="text-base font-bold text-[#0c2340]">পিন পরিবর্তন করুন</h3>
        </div>
        {pinError && <p className="text-xs text-rose-600 font-medium">{pinError}</p>}
        {pinMsg && (
          <p className="text-xs text-teal-700 font-medium bg-teal-50 border border-teal-200 rounded-xl p-3">
            {pinMsg}
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="বর্তমান পিন" required>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={oldPin}
              onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))}
              placeholder="বর্তমান পিন"
              className={inputCls}
            />
          </Field>
          <Field label="নতুন পিন (৪ বা ৬ সংখ্যা)" required>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              placeholder="নতুন পিন"
              className={inputCls}
            />
          </Field>
          <Field label="নতুন পিন নিশ্চিত করুন" required>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
              placeholder="পুনরায় দিন"
              className={inputCls}
            />
          </Field>
        </div>
        <button type="submit" disabled={changingPin} className={navyBtnCls}>
          {changingPin ? 'এনক্রিপশন আপডেট হচ্ছে...' : 'পিন পরিবর্তন ও রি-এনক্রিপ্ট করুন'}
        </button>
      </form>
    </div>
  );
};
