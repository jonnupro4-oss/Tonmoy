import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BarChart3,
  Bell,
  Building2,
  Calculator,
  CalendarClock,
  CreditCard,
  Download,
  HardDriveDownload,
  Home,
  Lock,
  Menu,
  PiggyBank,
  Receipt,
  ShieldCheck,
  Smartphone,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AppDataState,
  AppSettings,
  AppTab,
  Installment,
  Loan,
  Member,
  Payment,
  ReminderItem,
  Samity,
  SavingsTransaction,
  SecurityMeta,
  SubSection,
  TaskItem,
} from './types';
import {
  DEFAULT_SETTINGS,
  deleteById,
  deleteManyByIds,
  eraseAllLocalData,
  getSecurityMeta,
  getSettings,
  loadAllData,
  putEncrypted,
  putManyEncrypted,
  replaceAllData,
  requestPersistentStorage,
  saveSecurityMeta,
  saveSettings,
} from './lib/db';
import {generateId, generateReceiptNo, toBnDigits, todayISO} from './lib/format';
import {configureNativeBars, registerAndroidBackButton} from './lib/capacitor';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {usePWAInstall} from './hooks/usePWAInstall';
import {PinLockScreen} from './components/PinLockScreen';
import {DashboardView} from './components/DashboardView';
import {SamitiesView} from './components/SamitiesView';
import {MembersView} from './components/MembersView';
import {SavingsView} from './components/SavingsView';
import {LoanCalculatorView} from './components/LoanCalculatorView';
import {LoansView, type LoanPreset} from './components/LoansView';
import {PaymentsView} from './components/PaymentsView';
import {ScheduleView} from './components/ScheduleView';
import {ReportsView} from './components/ReportsView';
import {BackupRestoreView} from './components/BackupRestoreView';
import {SecuritySettingsView} from './components/SecuritySettingsView';
import {InstallGuideView} from './components/InstallGuideView';
import {MoreHubView} from './components/MoreHubView';

const EMPTY_DATA: AppDataState = {
  samities: [],
  members: [],
  savings: [],
  loans: [],
  installments: [],
  payments: [],
  tasks: [],
  reminders: [],
};

export default function App() {
  const isOnline = useOnlineStatus();
  const {isInstallable, isInstalled, install} = usePWAInstall();

  const [booting, setBooting] = useState(true);
  const [securityMeta, setSecurityMeta] = useState<SecurityMeta | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null);
  const [data, setData] = useState<AppDataState>(EMPTY_DATA);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<string>('');

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [subSection, setSubSection] = useState<SubSection | null>(null);
  const [membersSamityFilter, setMembersSamityFilter] = useState<string>('all');
  const [loanPreset, setLoanPreset] = useState<LoanPreset | null>(null);
  const [focusInstallmentId, setFocusInstallmentId] = useState<string | null>(null);

  const lastActivityRef = useRef<number>(Date.now());
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const backStateRef = useRef<{
    unlocked: boolean;
    subSection: SubSection | null;
    activeTab: AppTab;
  }>({unlocked: false, subSection: null, activeTab: 'dashboard'});

  useEffect(() => {
    backStateRef.current = {
      unlocked: Boolean(cryptoKey),
      subSection,
      activeTab,
    };
  }, [cryptoKey, subSection, activeTab]);

  // Configure Android status bar and hardware back button on native Capacitor builds
  useEffect(() => {
    void configureNativeBars();
    return registerAndroidBackButton(() => {
      // 1. If a dialog/modal sheet is open, close it first via Escape handler
      if (document.querySelector('[role="dialog"]')) {
        window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
        return true;
      }
      const {unlocked, subSection: currSub, activeTab: currTab} = backStateRef.current;
      // 2. If locked, allow Android to exit app cleanly
      if (!unlocked) return false;
      // 3. If inside a sub-section, return to parent tab
      if (currSub) {
        setSubSection(null);
        if (currSub === 'members') setMembersSamityFilter('all');
        return true;
      }
      // 4. If on another bottom tab, return to home dashboard
      if (currTab !== 'dashboard') {
        setActiveTab('dashboard');
        return true;
      }
      // 5. On home dashboard, allow default exit
      return false;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 3000);
  }, []);

  // Load security metadata & non-sensitive settings from IndexedDB on boot
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [sec, cfg] = await Promise.all([getSecurityMeta(), getSettings()]);
        if (!active) return;
        setSecurityMeta(sec);
        setSettings(cfg);
      } catch {
        if (!active) return;
        showToast('লোকাল ডেটাবেস খুলতে সমস্যা হয়েছে।');
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  const handleLock = useCallback(() => {
    setCryptoKey(null);
    setData(EMPTY_DATA);
    setSubSection(null);
    setActiveTab('dashboard');
  }, []);

  // Auto-lock after configurable inactivity period
  useEffect(() => {
    if (!cryptoKey) return;
    lastActivityRef.current = Date.now();
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, markActive, {passive: true}));

    const interval = window.setInterval(() => {
      const limitMin = settings.autoLockMinutes;
      if (limitMin <= 0) return;
      if (Date.now() - lastActivityRef.current >= limitMin * 60_000) {
        handleLock();
      }
    }, 10_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.clearInterval(interval);
    };
  }, [cryptoKey, settings.autoLockMinutes, handleLock]);

  // In-app reminder check & optional browser notification when app is open
  useEffect(() => {
    if (!cryptoKey) return;
    const checkReminders = () => {
      const now = new Date();
      const today = todayISO();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      for (const rem of data.reminders) {
        if (rem.completed || rem.dismissed) continue;
        const isDue = rem.date < today || (rem.date === today && rem.time <= hhmm);
        if (
          isDue &&
          settings.notificationsEnabled &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted' &&
          !notifiedIdsRef.current.has(rem.id)
        ) {
          notifiedIdsRef.current.add(rem.id);
          try {
            new Notification('SEBA Field Manager রিমাইন্ডার', {
              body: rem.title,
              icon: '/pwa-192x192.png',
            });
          } catch {
            // Ignore environments where Notification constructor is restricted
          }
        }
      }
    };
    checkReminders();
    const id = window.setInterval(checkReminders, 30_000);
    return () => window.clearInterval(id);
  }, [cryptoKey, data.reminders, settings.notificationsEnabled]);

  const dueReminderBanner = useMemo(() => {
    const today = todayISO();
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return data.reminders.find(
      (r) => !r.completed && !r.dismissed && (r.date < today || (r.date === today && r.time <= hhmm)),
    );
  }, [data.reminders]);

  const handleUnlocked = async (key: CryptoKey, createdMeta?: SecurityMeta) => {
    setLoadingData(true);
    try {
      if (createdMeta) {
        await saveSecurityMeta(createdMeta);
        setSecurityMeta(createdMeta);
        void requestPersistentStorage();
      }
      const loaded = await loadAllData(key);
      setData(loaded);
      setCryptoKey(key);
      lastActivityRef.current = Date.now();
    } catch {
      showToast('রেকর্ড ডিক্রিপ্ট করতে সমস্যা হয়েছে।');
    } finally {
      setLoadingData(false);
    }
  };

  const handleResetAllData = async () => {
    await eraseAllLocalData();
    setSecurityMeta(null);
    setSettings(DEFAULT_SETTINGS);
    setData(EMPTY_DATA);
    setCryptoKey(null);
    showToast('সকল স্থানীয় ডেটা রিসেট করা হয়েছে।');
  };

  // --- Encrypted CRUD Handlers ---
  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const next = {...settings, ...patch};
    await saveSettings(next);
    setSettings(next);
  };

  const handleSaveSamity = async (samity: Samity) => {
    if (!cryptoKey) return;
    await putEncrypted('samities', samity, cryptoKey);
    setData((prev) => {
      const idx = prev.samities.findIndex((s) => s.id === samity.id);
      const next = idx >= 0 ? prev.samities.map((s) => (s.id === samity.id ? samity : s)) : [...prev.samities, samity];
      return {...prev, samities: next};
    });
    showToast('সমিতির তথ্য সংরক্ষিত হয়েছে।');
  };

  const handleDeleteSamity = async (id: string) => {
    await deleteById('samities', id);
    setData((prev) => ({...prev, samities: prev.samities.filter((s) => s.id !== id)}));
    showToast('সমিতি মুছে ফেলা হয়েছে।');
  };

  const handleSaveMember = async (member: Member) => {
    if (!cryptoKey) return;
    await putEncrypted('members', member, cryptoKey);
    setData((prev) => {
      const idx = prev.members.findIndex((m) => m.id === member.id);
      const next = idx >= 0 ? prev.members.map((m) => (m.id === member.id ? member : m)) : [...prev.members, member];
      return {...prev, members: next};
    });
    showToast('সদস্যের তথ্য সংরক্ষিত হয়েছে।');
  };

  const handleDeleteMember = async (id: string) => {
    await deleteById('members', id);
    setData((prev) => ({...prev, members: prev.members.filter((m) => m.id !== id)}));
    showToast('সদস্য মুছে ফেলা হয়েছে।');
  };

  const handleAddSavings = async (tx: SavingsTransaction, receiptNo: string) => {
    if (!cryptoKey) return;
    const payment: Payment = {
      id: generateId('pay'),
      receiptNo,
      memberId: tx.memberId,
      samityId: tx.samityId,
      category: tx.type === 'deposit' ? 'savings_deposit' : 'savings_withdrawal',
      amount: tx.amount,
      date: tx.date,
      note: tx.note || (tx.type === 'deposit' ? 'সঞ্চয় জমা' : 'সঞ্চয় উত্তোলন'),
      createdAt: tx.createdAt,
    };
    await Promise.all([
      putEncrypted('savings', tx, cryptoKey),
      putEncrypted('payments', payment, cryptoKey),
    ]);
    setData((prev) => ({
      ...prev,
      savings: [tx, ...prev.savings],
      payments: [payment, ...prev.payments],
    }));
    showToast(tx.type === 'deposit' ? 'সঞ্চয় জমা সংরক্ষিত হয়েছে।' : 'উত্তোলন সংরক্ষিত হয়েছে।');
  };

  const handleDeleteSavings = async (id: string) => {
    await deleteById('savings', id);
    setData((prev) => ({...prev, savings: prev.savings.filter((t) => t.id !== id)}));
    showToast('সঞ্চয় লেনদেন মুছে ফেলা হয়েছে।');
  };

  const handleCreateLoan = async (loan: Loan, installments: Installment[]) => {
    if (!cryptoKey) return;
    await Promise.all([
      putEncrypted('loans', loan, cryptoKey),
      putManyEncrypted('installments', installments, cryptoKey),
    ]);
    setData((prev) => ({
      ...prev,
      loans: [loan, ...prev.loans],
      installments: [...prev.installments, ...installments],
    }));
    showToast('নতুন ঋণ ও কিস্তির সময়সূচি তৈরি হয়েছে।');
  };

  const handleCollectInstallment = async ({
    installment,
    amount,
    date,
    note,
  }: {
    installment: Installment;
    amount: number;
    date: string;
    note: string;
  }) => {
    if (!cryptoKey) return;
    const newPaid = installment.paidAmount + amount;
    const updatedInst: Installment = {
      ...installment,
      paidAmount: newPaid,
      paidDate: date,
      status: newPaid >= installment.dueAmount ? 'paid' : 'partial',
    };
    const payment: Payment = {
      id: generateId('pay'),
      receiptNo: generateReceiptNo(),
      memberId: installment.memberId,
      samityId: installment.samityId,
      loanId: installment.loanId,
      installmentId: installment.id,
      category: 'installment',
      amount,
      date,
      note: note || `কিস্তি নং ${toBnDigits(installment.number)} আদায়`,
      createdAt: new Date().toISOString(),
    };

    const nextInstallments = data.installments.map((i) =>
      i.id === updatedInst.id ? updatedInst : i,
    );
    const loanInstallments = nextInstallments.filter((i) => i.loanId === installment.loanId);
    const allPaid = loanInstallments.every((i) => i.status === 'paid');
    const targetLoan = data.loans.find((l) => l.id === installment.loanId);
    const updatedLoan = targetLoan
      ? {...targetLoan, status: allPaid ? ('closed' as const) : ('active' as const)}
      : null;

    await Promise.all([
      putEncrypted('installments', updatedInst, cryptoKey),
      putEncrypted('payments', payment, cryptoKey),
      updatedLoan ? putEncrypted('loans', updatedLoan, cryptoKey) : Promise.resolve(),
    ]);

    setData((prev) => ({
      ...prev,
      installments: nextInstallments,
      payments: [payment, ...prev.payments],
      loans: updatedLoan
        ? prev.loans.map((l) => (l.id === updatedLoan.id ? updatedLoan : l))
        : prev.loans,
    }));
    showToast('কিস্তি আদায় সফলভাবে সংরক্ষিত হয়েছে।');
  };

  const handleDeleteLoan = async (loanId: string) => {
    const instIds = data.installments.filter((i) => i.loanId === loanId).map((i) => i.id);
    await Promise.all([
      deleteById('loans', loanId),
      deleteManyByIds('installments', instIds),
    ]);
    setData((prev) => ({
      ...prev,
      loans: prev.loans.filter((l) => l.id !== loanId),
      installments: prev.installments.filter((i) => i.loanId !== loanId),
    }));
    showToast('ঋণ ও এর কিস্তিগুলো মুছে ফেলা হয়েছে।');
  };

  const handleSaveTask = async (task: TaskItem) => {
    if (!cryptoKey) return;
    await putEncrypted('tasks', task, cryptoKey);
    setData((prev) => {
      const idx = prev.tasks.findIndex((t) => t.id === task.id);
      const next = idx >= 0 ? prev.tasks.map((t) => (t.id === task.id ? task : t)) : [task, ...prev.tasks];
      return {...prev, tasks: next};
    });
  };

  const handleDeleteTask = async (id: string) => {
    await deleteById('tasks', id);
    setData((prev) => ({...prev, tasks: prev.tasks.filter((t) => t.id !== id)}));
  };

  const handleToggleTask = async (taskId: string) => {
    const t = data.tasks.find((item) => item.id === taskId);
    if (t) await handleSaveTask({...t, completed: !t.completed});
  };

  const handleSaveReminder = async (rem: ReminderItem) => {
    if (!cryptoKey) return;
    await putEncrypted('reminders', rem, cryptoKey);
    setData((prev) => {
      const idx = prev.reminders.findIndex((r) => r.id === rem.id);
      const next = idx >= 0 ? prev.reminders.map((r) => (r.id === rem.id ? rem : r)) : [rem, ...prev.reminders];
      return {...prev, reminders: next};
    });
  };

  const handleDeleteReminder = async (id: string) => {
    await deleteById('reminders', id);
    setData((prev) => ({...prev, reminders: prev.reminders.filter((r) => r.id !== id)}));
  };

  const handleRestoreData = async (newData: AppDataState, newSettings?: Partial<AppSettings>) => {
    if (!cryptoKey) return;
    await replaceAllData(newData, cryptoKey);
    setData(newData);
    if (newSettings) {
      await handleUpdateSettings(newSettings);
    }
    showToast('ব্যাকআপ সফলভাবে পুনরুদ্ধার হয়েছে।');
  };

  const handleChangePinAndReencrypt = async (newMeta: SecurityMeta, newKey: CryptoKey) => {
    await replaceAllData(data, newKey, newMeta);
    setSecurityMeta(newMeta);
    setCryptoKey(newKey);
    showToast('পিন ও এনক্রিপশন সফলভাবে হালনাগাদ হয়েছে।');
  };

  const navigateTab = (tab: AppTab) => {
    setActiveTab(tab);
    setSubSection(null);
  };

  const openSection = (section: SubSection) => {
    setSubSection(section);
  };

  // --- Boot / Lock Gates ---
  if (booting || loadingData) {
    return (
      <div className="min-h-dvh bg-[#0c2340] text-white flex flex-col items-center justify-center p-6">
        <div className="w-14 h-14 rounded-2xl bg-teal-600/20 border border-teal-400/30 flex items-center justify-center mb-4">
          <Lock className="w-7 h-7 text-teal-300" />
        </div>
        <p className="text-base font-bold">SEBA Field Manager</p>
        <p className="text-xs text-slate-300 mt-1">
          {loadingData ? 'এনক্রিপ্টেড লোকাল তথ্য খোলা হচ্ছে...' : 'প্রস্তুত হচ্ছে...'}
        </p>
      </div>
    );
  }

  if (!cryptoKey || !securityMeta) {
    return (
      <PinLockScreen
        securityMeta={securityMeta}
        onUnlocked={handleUnlocked}
        onResetAllData={handleResetAllData}
      />
    );
  }

  const renderMainContent = () => {
    if (subSection === 'members') {
      return (
        <MembersView
          data={data}
          initialSamityFilter={membersSamityFilter}
          onBack={() => {
            setSubSection(null);
            setMembersSamityFilter('all');
          }}
          onSaveMember={handleSaveMember}
          onDeleteMember={handleDeleteMember}
        />
      );
    }
    if (subSection === 'savings') {
      return (
        <SavingsView
          data={data}
          onBack={() => setSubSection(null)}
          onAddSavings={handleAddSavings}
          onDeleteSavings={handleDeleteSavings}
        />
      );
    }
    if (subSection === 'payments') {
      return <PaymentsView data={data} onBack={() => setSubSection(null)} />;
    }
    if (subSection === 'calculator') {
      return (
        <LoanCalculatorView
          defaultRate={settings.defaultProfitRate}
          defaultMethod={settings.defaultMethod}
          onBack={() => setSubSection(null)}
          onDisbursePreset={(preset) => {
            setLoanPreset(preset);
            setSubSection(null);
            setActiveTab('loans');
          }}
        />
      );
    }
    if (subSection === 'reports') {
      return <ReportsView data={data} onBack={() => setSubSection(null)} />;
    }
    if (subSection === 'calendar' || subSection === 'reminders' || subSection === 'tasks') {
      return (
        <ScheduleView
          data={data}
          settings={settings}
          initialTab={subSection}
          onBack={() => setSubSection(null)}
          onSaveTask={handleSaveTask}
          onDeleteTask={handleDeleteTask}
          onSaveReminder={handleSaveReminder}
          onDeleteReminder={handleDeleteReminder}
          onUpdateSettings={handleUpdateSettings}
        />
      );
    }
    if (subSection === 'backup') {
      return (
        <BackupRestoreView
          data={data}
          settings={settings}
          onBack={() => setSubSection(null)}
          onRestoreData={handleRestoreData}
          onUpdateSettings={handleUpdateSettings}
        />
      );
    }
    if (subSection === 'security') {
      return (
        <SecuritySettingsView
          settings={settings}
          securityMeta={securityMeta}
          onBack={() => setSubSection(null)}
          onUpdateSettings={handleUpdateSettings}
          onChangePinAndReencrypt={handleChangePinAndReencrypt}
          onLockNow={handleLock}
        />
      );
    }
    if (subSection === 'install') {
      return <InstallGuideView onBack={() => setSubSection(null)} />;
    }

    switch (activeTab) {
      case 'samities':
        return (
          <SamitiesView
            data={data}
            onSaveSamity={handleSaveSamity}
            onDeleteSamity={handleDeleteSamity}
            onOpenMembersForSamity={(sid) => {
              setMembersSamityFilter(sid);
              setSubSection('members');
            }}
          />
        );
      case 'loans':
        return (
          <LoansView
            data={data}
            defaultRate={settings.defaultProfitRate}
            defaultMethod={settings.defaultMethod}
            preset={loanPreset}
            onClearPreset={() => setLoanPreset(null)}
            focusInstallmentId={focusInstallmentId}
            onClearFocusInstallment={() => setFocusInstallmentId(null)}
            onCreateLoan={handleCreateLoan}
            onCollectInstallment={handleCollectInstallment}
            onDeleteLoan={handleDeleteLoan}
          />
        );
      case 'schedule':
        return (
          <ScheduleView
            data={data}
            settings={settings}
            initialTab="tasks"
            onSaveTask={handleSaveTask}
            onDeleteTask={handleDeleteTask}
            onSaveReminder={handleSaveReminder}
            onDeleteReminder={handleDeleteReminder}
            onUpdateSettings={handleUpdateSettings}
          />
        );
      case 'more':
        return <MoreHubView onOpenSection={openSection} onLockNow={handleLock} />;
      case 'dashboard':
      default:
        return (
          <DashboardView
            data={data}
            settings={settings}
            onNavigateTab={navigateTab}
            onOpenSection={openSection}
            onQuickCollect={(instId) => {
              setFocusInstallmentId(instId);
              setActiveTab('loans');
            }}
            onToggleTask={handleToggleTask}
          />
        );
    }
  };

  const bottomNav: Array<{id: AppTab; label: string; icon: React.ComponentType<{className?: string}>}> = [
    {id: 'dashboard', label: 'হোম', icon: Home},
    {id: 'samities', label: 'সমিতি', icon: Building2},
    {id: 'loans', label: 'ঋণ', icon: CreditCard},
    {id: 'schedule', label: 'সময়সূচি', icon: CalendarClock},
    {id: 'more', label: 'আরও', icon: Menu},
  ];

  const desktopLinks: Array<{
    label: string;
    active: boolean;
    icon: React.ComponentType<{className?: string}>;
    onClick: () => void;
  }> = [
    {label: 'হোম ওভারভিউ', active: !subSection && activeTab === 'dashboard', icon: Home, onClick: () => navigateTab('dashboard')},
    {label: 'সমিতি', active: !subSection && activeTab === 'samities', icon: Building2, onClick: () => navigateTab('samities')},
    {label: 'সদস্য নিবন্ধন', active: subSection === 'members', icon: Users, onClick: () => openSection('members')},
    {label: 'সঞ্চয় হিসাব', active: subSection === 'savings', icon: PiggyBank, onClick: () => openSection('savings')},
    {label: 'ঋণ ও কিস্তি', active: !subSection && activeTab === 'loans', icon: CreditCard, onClick: () => navigateTab('loans')},
    {label: 'ঋণ ক্যালকুলেটর', active: subSection === 'calculator', icon: Calculator, onClick: () => openSection('calculator')},
    {label: 'পেমেন্ট ইতিহাস', active: subSection === 'payments', icon: Receipt, onClick: () => openSection('payments')},
    {label: 'কাজ ও ক্যালেন্ডার', active: (!subSection && activeTab === 'schedule') || subSection === 'calendar' || subSection === 'tasks' || subSection === 'reminders', icon: CalendarClock, onClick: () => navigateTab('schedule')},
    {label: 'রিপোর্ট ও এক্সপোর্ট', active: subSection === 'reports', icon: BarChart3, onClick: () => openSection('reports')},
    {label: 'ব্যাকআপ ও রিস্টোর', active: subSection === 'backup', icon: HardDriveDownload, onClick: () => openSection('backup')},
    {label: 'পিন ও নিরাপত্তা', active: subSection === 'security', icon: ShieldCheck, onClick: () => openSection('security')},
    {label: 'Android ইনস্টল', active: subSection === 'install', icon: Smartphone, onClick: () => openSection('install')},
  ];

  return (
    <div className="min-h-dvh bg-[#f4f7fb] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0c2340] text-white z-30">
        <div className="px-5 py-5 border-b border-white/10">
          <h1 className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
            SEBA Field Manager
          </h1>
          <p className="text-xs text-teal-300 mt-0.5">ব্যক্তিগত অফলাইন সংস্করণ</p>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {desktopLinks.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                  item.active
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-white/10 space-y-2">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="w-full min-h-[42px] px-3 rounded-xl bg-teal-600/20 hover:bg-teal-600/30 border border-teal-400/30 text-teal-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>অ্যাপ ইনস্টল করুন</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLock}
            className="w-full min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>লক করুন</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Compact Top Bar (Mobile) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-[#0c2340] text-white px-4 flex items-center justify-between gap-3 pt-safe">
          <button
            type="button"
            onClick={() => navigateTab('dashboard')}
            className="text-base font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            SEBA Field Manager
          </button>
          <div className="flex items-center gap-1 shrink-0">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                aria-label="অ্যাপ ইনস্টল করুন"
                className="min-h-[40px] px-2.5 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ইনস্টল</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLock}
              aria-label="অ্যাপ লক করুন"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Lock className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Offline Banner */}
        {!isOnline && (
          <div className="bg-amber-500 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>অফলাইন মোড — আপনার সকল তথ্য এই ফোনেই সুরক্ষিত ও ব্যবহারযোগ্য।</span>
          </div>
        )}

        {/* Due In-App Reminder Banner */}
        {dueReminderBanner && (
          <div className="bg-teal-50 border-b border-teal-200 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-teal-900">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-teal-700 shrink-0" />
              <span className="font-semibold truncate">রিমাইন্ডার: {dueReminderBanner.title}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleSaveReminder({...dueReminderBanner, completed: true})}
                className="min-h-[34px] px-2.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                সম্পন্ন
              </button>
              <button
                type="button"
                onClick={() => void handleSaveReminder({...dueReminderBanner, dismissed: true})}
                aria-label="বন্ধ করুন"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-teal-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10">
          {renderMainContent()}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="প্রধান নেভিগেশন"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {bottomNav.map((item) => {
            const Icon = item.icon;
            const active = !subSection && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors cursor-pointer ${
                  active ? 'text-teal-700' : 'text-slate-500 hover:text-[#0c2340]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Subtle Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#0c2340] text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
