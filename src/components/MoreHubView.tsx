import React from 'react';
import {
  BarChart3,
  Bell,
  Calculator,
  Calendar,
  ChevronRight,
  HardDriveDownload,
  Lock,
  PiggyBank,
  Receipt,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import type {SubSection} from '../types';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {SectionHeader} from './UI';

interface MoreHubViewProps {
  onOpenSection: (section: SubSection) => void;
  onLockNow: () => void;
}

export const MoreHubView: React.FC<MoreHubViewProps> = ({onOpenSection, onLockNow}) => {
  const {isInstalled} = usePWAInstall();

  const groups: Array<{
    title: string;
    items: Array<{id: SubSection; label: string; desc: string; icon: React.ComponentType<{className?: string}>}>;
  }> = [
    {
      title: 'মাঠপর্যায়ের কার্যক্রম',
      items: [
        {id: 'members', label: 'সদস্য নিবন্ধন', desc: 'নতুন সদস্য যোগ, প্রোফাইল ও খোঁজ', icon: Users},
        {id: 'savings', label: 'সঞ্চয় ব্যবস্থাপনা', desc: 'জমা, উত্তোলন ও সদস্যভিত্তিক স্থিতি', icon: PiggyBank},
        {id: 'payments', label: 'পেমেন্ট ইতিহাস', desc: 'সকল রসিদ ও আদায়ের তারিখভিত্তিক তালিকা', icon: Receipt},
        {id: 'calculator', label: 'SEBA ঋণ ক্যালকুলেটর', desc: 'ফ্ল্যাট ও ক্রমহ্রাসমান মুনাফা হিসাব', icon: Calculator},
      ],
    },
    {
      title: 'রিপোর্ট ও পরিকল্পনা',
      items: [
        {id: 'reports', label: 'রিপোর্ট ও এক্সপোর্ট', desc: 'সমিতি সারসংক্ষেপ, CSV ও Excel (.xls)', icon: BarChart3},
        {id: 'calendar', label: 'ক্যালেন্ডার', desc: 'সভার দিন, কিস্তি ও কাজের সময়সূচি', icon: Calendar},
        {id: 'reminders', label: 'রিমাইন্ডার', desc: 'ইন-অ্যাপ ও অফলাইন স্মারক', icon: Bell},
      ],
    },
    {
      title: 'নিরাপত্তা ও সংরক্ষণ',
      items: [
        {id: 'backup', label: 'ব্যাকআপ ও রিস্টোর', desc: 'এনক্রিপ্টেড ফাইল ও ডেটা পুনরুদ্ধার', icon: HardDriveDownload},
        {id: 'security', label: 'পিন ও নিরাপত্তা সেটিংস', desc: 'পিন পরিবর্তন ও অটো-লক সময়', icon: ShieldCheck},
        {
          id: 'install',
          label: 'Android ইনস্টল গাইড',
          desc: isInstalled ? 'স্ট্যান্ডঅ্যালোন মোডে চালু আছে' : 'হোম স্ক্রিনে অফলাইন অ্যাপ হিসেবে যোগ করুন',
          icon: Smartphone,
        },
      ],
    },
  ];

  return (
    <div className="space-y-5">
      <SectionHeader
        title="আরও অপশন"
        subtitle="SEBA Field Manager – Personal Offline Edition"
      />

      {groups.map((group) => (
        <section key={group.title} className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-500 px-1">{group.title}</h3>
          <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenSection(item.id)}
                  className="w-full min-h-[64px] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#f0f5fc] text-[#0c2340] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0c2340] truncate">{item.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">{item.desc}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <button
        type="button"
        onClick={onLockNow}
        className="w-full min-h-[50px] rounded-2xl bg-[#0c2340] hover:bg-[#13325b] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <Lock className="w-4 h-4" />
        <span>অ্যাপ এখনই লক করুন</span>
      </button>
    </div>
  );
};
