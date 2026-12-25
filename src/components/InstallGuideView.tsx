import React from 'react';
import {CheckCircle2, Download, Smartphone, WifiOff} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {primaryBtnCls, SectionHeader} from './UI';

interface InstallGuideViewProps {
  onBack?: () => void;
}

export const InstallGuideView: React.FC<InstallGuideViewProps> = ({onBack}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Android Chrome ইনস্টল ও প্রকাশ গাইড"
        subtitle="অফলাইন মোবাইল অ্যাপ হিসেবে হোম স্ক্রিনে ইনস্টল করুন"
        onBack={onBack}
      />

      {/* Live Install Status / Prompt */}
      <div className="bg-[#0c2340] text-white rounded-2xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-teal-600/25 flex items-center justify-center shrink-0">
            <Smartphone className="w-6 h-6 text-teal-300" />
          </div>
          <div>
            <h3 className="text-base font-bold">
              {isInstalled
                ? 'অ্যাপটি ইতিমধ্যেই ইনস্টল করা আছে'
                : 'ফোনে অ্যাপ হিসেবে ইনস্টল করুন'}
            </h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              {isInstalled
                ? 'আপনি বর্তমানে স্ট্যান্ডঅ্যালোন (standalone) মোডে SEBA Field Manager ব্যবহার করছেন।'
                : 'ইনস্টল করার পর ইন্টারনেট ছাড়াই সরাসরি হোম স্ক্রিন থেকে সম্পূর্ণ অফলাইনে অ্যাপটি ব্যবহার করতে পারবেন।'}
            </p>
          </div>
        </div>
        {!isInstalled && isInstallable && (
          <button type="button" onClick={() => void install()} className={`w-full sm:w-auto ${primaryBtnCls}`}>
            <Download className="w-4 h-4" />
            <span>এখনই অ্যাপ ইনস্টল করুন</span>
          </button>
        )}
      </div>

      {/* Android Chrome Steps */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
        <h3 className="text-base font-bold text-[#0c2340]">১. Android Chrome-এ ইনস্টল করার ধাপ</h3>
        <ol className="space-y-2.5 text-sm text-slate-700 leading-relaxed list-decimal list-inside">
          <li>HTTPS লিংকে Google Chrome দিয়ে অ্যাপটি একবার চালু করুন।</li>
          <li>উপরের <strong>এখনই অ্যাপ ইনস্টল করুন</strong> বাটনে অথবা Chrome-এর উপরের ডানদিকের তিন ডট (⋮) মেনুতে ট্যাপ করুন।</li>
          <li><strong>Install app</strong> অথবা <strong>Add to Home screen</strong> নির্বাচন করুন।</li>
          <li>নিশ্চিত করলে হোম স্ক্রিনে <strong>SEBA Manager</strong> আইকন যুক্ত হবে এবং সাধারণ অ্যাপের মতো ফুল-স্ক্রিন (standalone) চালু হবে।</li>
        </ol>
      </section>

      {isIOS && (
        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-2">
          <h3 className="text-base font-bold text-[#0c2340]">iPhone / iPad (Safari)</h3>
          <p className="text-sm text-slate-700 leading-relaxed">
            Safari-এর নিচের <strong>Share</strong> বাটনে ট্যাপ করুন, তারপর <strong>Add to Home Screen</strong> নির্বাচন করুন।
          </p>
        </section>
      )}

      {/* Offline Confirmation */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
        <div className="flex items-center gap-2 text-[#0c2340]">
          <WifiOff className="w-5 h-5 text-teal-600" />
          <h3 className="text-base font-bold">২. অফলাইন ব্যবহার ও নিরাপত্তা নিশ্চিতকরণ</h3>
        </div>
        <ul className="space-y-2 text-sm text-slate-700">
          {[
            'প্রথমবার খোলার পর অ্যাপের সকল ফাইল (HTML, CSS, JS, আইকন) সার্ভিস ওয়ার্কারে ক্যাশ হয়।',
            'কোনো ব্যক্তিগত বা আর্থিক তথ্য সার্ভিস ওয়ার্কার ক্যাশে রাখা হয় না—সব IndexedDB-তে এনক্রিপ্ট থাকে।',
            'ফোনের ইন্টারনেট/মোবাইল ডেটা বন্ধ থাকলেও সকল হিসাব, কিস্তি আদায় ও ক্যালকুলেটর কাজ করবে।',
          ].map((line) => (
            <li key={line} className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-1" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Publishing notes */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-2">
        <h3 className="text-base font-bold text-[#0c2340]">৩. প্রকাশ (Publishing) নির্দেশিকা</h3>
        <p className="text-sm text-slate-700 leading-relaxed">
          PWA ইনস্টলেশন ও Web Crypto এনক্রিপশন সঠিকভাবে কাজ করতে অবশ্যই <strong>HTTPS</strong> হোস্টিং ব্যবহার করুন (যেমন অ্যাপের পাবলিশ করা HTTPS লিংক)। একবার আপনার ফোনে ইনস্টল হয়ে গেলে দৈনন্দিন ব্যবহারে কোনো কম্পিউটার বা সার্ভারের প্রয়োজন হবে না।
        </p>
      </section>
    </div>
  );
};
