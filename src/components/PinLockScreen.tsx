import React, {useEffect, useState} from 'react';
import {Delete, Lock, ShieldCheck, AlertTriangle} from 'lucide-react';
import type {SecurityMeta} from '../types';
import {createSecurityMeta, isWebCryptoAvailable, verifyPinAndDeriveKey} from '../lib/crypto';
import {toBnDigits} from '../lib/format';

interface PinLockScreenProps {
  securityMeta: SecurityMeta | null;
  onUnlocked: (key: CryptoKey, createdMeta?: SecurityMeta) => void;
  onResetAllData?: () => Promise<void>;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  securityMeta,
  onUnlocked,
  onResetAllData,
}) => {
  const isSetupMode = securityMeta === null;
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [pinLength, setPinLength] = useState<number>(securityMeta?.pinLength || 4);
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [failCount, setFailCount] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const cryptoSupported = isWebCryptoAvailable();

  useEffect(() => {
    if (!cooldownUntil) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownLeft(left);
      if (left === 0) setCooldownUntil(0);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  const targetLength = isSetupMode ? pinLength : securityMeta.pinLength;

  const submitPin = async (entered: string) => {
    if (busy || cooldownLeft > 0) return;
    setError('');

    if (isSetupMode) {
      if (step === 'enter') {
        if (entered.length !== pinLength) {
          setError(`${toBnDigits(pinLength)} সংখ্যার পিন দিন।`);
          return;
        }
        setFirstPin(entered);
        setPin('');
        setStep('confirm');
        return;
      }
      if (entered !== firstPin) {
        setError('পিন মেলেনি। আবার নতুন পিন দিন।');
        setPin('');
        setFirstPin('');
        setStep('enter');
        return;
      }
      setBusy(true);
      try {
        const {meta, key} = await createSecurityMeta(entered);
        onUnlocked(key, meta);
      } catch {
        setError('পিন সংরক্ষণ করা যায়নি। ব্রাউজার আপডেট আছে কিনা দেখুন।');
        setBusy(false);
      }
      return;
    }

    // Unlock existing vault
    setBusy(true);
    try {
      const derivedKey = await verifyPinAndDeriveKey(entered, securityMeta);
      if (derivedKey) {
        setFailCount(0);
        onUnlocked(derivedKey);
      } else {
        const nextFail = failCount + 1;
        setFailCount(nextFail);
        setPin('');
        if (nextFail >= 5) {
          setCooldownUntil(Date.now() + 30_000);
          setError('একাধিকবার ভুল পিন দেওয়া হয়েছে। ৩০ সেকেন্ড অপেক্ষা করুন।');
        } else {
          setError(`ভুল পিন। আর ${toBnDigits(5 - nextFail)} বার চেষ্টার পর সাময়িক বিরতি হবে।`);
        }
        setBusy(false);
      }
    } catch {
      setError('যাচাই করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
      setBusy(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (busy || cooldownLeft > 0) return;
    if (pin.length >= targetLength) return;
    const next = pin + digit;
    setPin(next);
    setError('');
    if (next.length === targetLength) {
      window.setTimeout(() => {
        void submitPin(next);
      }, 120);
    }
  };

  const handleBackspace = () => {
    if (busy) return;
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showResetConfirm) return;
      if (/^[0-9]$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Enter' && pin.length === targetLength) {
        void submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const heading = isSetupMode
    ? step === 'enter'
      ? 'ব্যক্তিগত পিন সেট করুন'
      : 'পিনটি পুনরায় লিখুন'
    : 'SEBA Field Manager';

  const subheading = isSetupMode
    ? step === 'enter'
      ? 'আপনার স্থানীয় তথ্য এনক্রিপ্ট ও সুরক্ষিত রাখতে একটি গোপন পিন তৈরি করুন।'
      : 'নিশ্চিত হতে একই পিন আবার দিন।'
    : 'আপনার ব্যক্তিগত অফলাইন হিসাব খুলতে পিন দিন।';

  return (
    <div className="min-h-dvh bg-[#0c2340] text-white flex flex-col items-center justify-between px-6 py-8 pt-safe pb-safe">
      <div className="w-full max-w-sm flex flex-col items-center text-center mt-4">
        <div className="w-16 h-16 rounded-2xl bg-teal-600/20 border border-teal-400/30 flex items-center justify-center mb-5">
          {isSetupMode ? (
            <ShieldCheck className="w-8 h-8 text-teal-300" />
          ) : (
            <Lock className="w-8 h-8 text-teal-300" />
          )}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white">{heading}</h1>
        <p className="text-sm text-slate-300 mt-2 leading-relaxed max-w-xs">{subheading}</p>

        {!cryptoSupported && (
          <div className="mt-4 p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs leading-relaxed">
            এই ব্রাউজারে Web Crypto API চালু নেই। অনুগ্রহ করে HTTPS বা আধুনিক Android Chrome ব্যবহার করুন।
          </div>
        )}

        {isSetupMode && step === 'enter' && (
          <div className="flex items-center gap-2 mt-5 p-1 rounded-xl bg-white/10">
            {[4, 6].map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => {
                  setPinLength(len);
                  setPin('');
                  setError('');
                }}
                className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  pinLength === len
                    ? 'bg-teal-500 text-[#071526]'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                {toBnDigits(len)} সংখ্যার পিন
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-center gap-4 mt-7 mb-3" aria-label="পিন ডট">
          {Array.from({length: targetLength}).map((_, i) => (
            <span
              key={i}
              className={`w-4 h-4 rounded-full border-2 transition-all ${
                i < pin.length
                  ? 'bg-teal-400 border-teal-400 scale-110'
                  : 'border-slate-500 bg-transparent'
              }`}
            />
          ))}
        </div>

        <div className="min-h-[24px] mt-1">
          {busy ? (
            <p className="text-xs text-teal-300">যাচাই করা হচ্ছে...</p>
          ) : error ? (
            <p className="text-xs text-rose-300 font-medium">{error}</p>
          ) : cooldownLeft > 0 ? (
            <p className="text-xs text-amber-300">
              {toBnDigits(cooldownLeft)} সেকেন্ড পর আবার চেষ্টা করুন।
            </p>
          ) : null}
        </div>
      </div>

      {/* Large Touch-Friendly Android Keypad */}
      <div className="w-full max-w-[300px] my-4">
        <div className="grid grid-cols-3 gap-3.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={busy || cooldownLeft > 0 || !cryptoSupported}
              onClick={() => handleDigit(digit)}
              className="h-16 rounded-2xl bg-white/10 hover:bg-white/15 active:bg-teal-500/30 active:scale-95 text-2xl font-semibold text-white transition-all cursor-pointer disabled:opacity-40"
            >
              {toBnDigits(digit)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setPin('');
              setError('');
              if (isSetupMode && step === 'confirm') {
                setStep('enter');
                setFirstPin('');
              }
            }}
            className="h-16 rounded-2xl text-xs font-medium text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
          >
            {isSetupMode && step === 'confirm' ? 'পিছনে' : 'মুছুন'}
          </button>
          <button
            type="button"
            disabled={busy || cooldownLeft > 0 || !cryptoSupported}
            onClick={() => handleDigit('0')}
            className="h-16 rounded-2xl bg-white/10 hover:bg-white/15 active:bg-teal-500/30 active:scale-95 text-2xl font-semibold text-white transition-all cursor-pointer disabled:opacity-40"
          >
            {toBnDigits('0')}
          </button>
          <button
            type="button"
            disabled={busy || pin.length === 0}
            onClick={handleBackspace}
            aria-label="একটি সংখ্যা মুছুন"
            className="h-16 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 flex items-center justify-center text-slate-200 transition-all cursor-pointer disabled:opacity-30"
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>
      </div>

      <div className="w-full max-w-sm text-center space-y-2.5">
        <p className="text-xs text-slate-400 leading-relaxed">
          পিন কখনো প্লেইনটেক্সটে সংরক্ষণ করা হয় না। আপনার সকল রেকর্ড এই ফোনের IndexedDB-তে AES-256-GCM দ্বারা এনক্রিপ্ট থাকে। এটি স্থানীয় ডিভাইস সুরক্ষা—সার্ভার-লেভেল অ্যাক্সেস কন্ট্রোল নয়।
        </p>
        {!isSetupMode && onResetAllData && (
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="text-xs text-slate-400 underline underline-offset-4 hover:text-rose-300 transition-colors py-2 cursor-pointer"
          >
            পিন ভুলে গেছেন? সকল লোকাল ডেটা রিসেট করুন
          </button>
        )}
      </div>

      {showResetConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm bg-white text-slate-900 rounded-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0c2340]">সকল স্থানীয় তথ্য মুছে ফেলবেন?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  পিন রিসেট করলে এই ফোনে সংরক্ষিত সকল সমিতি, সদস্য, সঞ্চয় ও ঋণের তথ্য স্থায়ীভাবে মুছে যাবে। ব্যাকআপ ফাইল থাকলে পরে পুনরুদ্ধার করতে পারবেন।
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowResetConfirm(false);
                  if (onResetAllData) await onResetAllData();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-white text-sm font-semibold cursor-pointer"
              >
                সব মুছুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
