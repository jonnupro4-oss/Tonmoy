import React, {useMemo} from 'react';
import {
  ArrowRight,
  Bell,
  Calculator,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  HardDriveDownload,
  PiggyBank,
  UserPlus,
  Users,
} from 'lucide-react';
import type {AppDataState, AppSettings, AppTab, SubSection} from '../types';
import {formatBDT, formatBnDate, formatBnWeekday, toBnDigits, todayISO} from '../lib/format';

interface DashboardViewProps {
  data: AppDataState;
  settings: AppSettings;
  onNavigateTab: (tab: AppTab) => void;
  onOpenSection: (section: SubSection) => void;
  onQuickCollect: (installmentId: string) => void;
  onToggleTask: (taskId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  settings,
  onNavigateTab,
  onOpenSection,
  onQuickCollect,
  onToggleTask,
}) => {
  const today = todayISO();

  const metrics = useMemo(() => {
    const activeMembers = data.members.filter((m) => m.status === 'active').length;
    const totalSavings = data.savings.reduce(
      (sum, t) => sum + (t.type === 'deposit' ? t.amount : -t.amount),
      0,
    );
    const activeLoans = data.loans.filter((l) => l.status !== 'closed');
    const totalOutstanding = data.installments
      .filter((inst) => inst.status !== 'paid')
      .reduce((sum, inst) => sum + Math.max(0, inst.dueAmount - inst.paidAmount), 0);

    const todayDueList = data.installments.filter(
      (inst) => inst.status !== 'paid' && inst.dueDate === today,
    );
    const overdueList = data.installments.filter(
      (inst) => inst.status !== 'paid' && inst.dueDate < today,
    );
    const todayCollected = data.payments
      .filter((p) => p.date === today && p.category !== 'savings_withdrawal')
      .reduce((sum, p) => sum + p.amount, 0);

    const todayDueAmount = todayDueList.reduce(
      (sum, i) => sum + Math.max(0, i.dueAmount - i.paidAmount),
      0,
    );
    const overdueAmount = overdueList.reduce(
      (sum, i) => sum + Math.max(0, i.dueAmount - i.paidAmount),
      0,
    );

    return {
      activeMembers,
      totalSavings,
      activeLoansCount: activeLoans.length,
      totalOutstanding,
      todayDueList,
      overdueList,
      todayCollected,
      todayDueAmount,
      overdueAmount,
    };
  }, [data, today]);

  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);
  const samityMap = useMemo(() => new Map(data.samities.map((s) => [s.id, s])), [data.samities]);

  const upcomingInstallments = useMemo(() => {
    return data.installments
      .filter((i) => i.status !== 'paid')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 5);
  }, [data.installments]);

  const todayTasks = useMemo(() => {
    return data.tasks
      .filter((t) => !t.completed && t.date <= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4);
  }, [data.tasks, today]);

  const activeRemindersCount = useMemo(
    () => data.reminders.filter((r) => !r.completed && !r.dismissed && r.date <= today).length,
    [data.reminders, today],
  );

  const needsBackupWarning = useMemo(() => {
    if (data.members.length === 0 && data.loans.length === 0) return false;
    if (!settings.lastBackupDate) return true;
    const days = (Date.now() - new Date(settings.lastBackupDate).getTime()) / (1000 * 60 * 60 * 24);
    return days >= 7;
  }, [data.members.length, data.loans.length, settings.lastBackupDate]);

  return (
    <div className="space-y-5">
      {/* Primary Navy Summary Panel */}
      <section className="rounded-2xl bg-[#0c2340] text-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-teal-300 font-medium">
              {formatBnDate(today)} · {formatBnWeekday(today)}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold mt-1 text-white">
              আসসালামু আলাইকুম, {settings.fieldOfficerName}
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              {settings.branchName} · সম্পূর্ণ অফলাইন লোকাল ভল্ট
            </p>
          </div>
          {activeRemindersCount > 0 && (
            <button
              type="button"
              onClick={() => onOpenSection('reminders')}
              className="min-h-[44px] px-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span>{toBnDigits(activeRemindersCount)}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 pt-5 border-t border-white/10">
          <div>
            <p className="text-xs text-slate-300">মোট সঞ্চয় স্থিতি</p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-white">
              {formatBDT(metrics.totalSavings)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-300">মোট ঋণ বকেয়া</p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-teal-300">
              {formatBDT(metrics.totalOutstanding)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-300">আজকের আদায়</p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-white">
              {formatBDT(metrics.todayCollected)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-300">বকেয়া কিস্তি ({toBnDigits(metrics.overdueList.length)}টি)</p>
            <p className={`text-xl sm:text-2xl font-bold tabular-nums mt-1 ${metrics.overdueAmount > 0 ? 'text-amber-300' : 'text-white'}`}>
              {formatBDT(metrics.overdueAmount)}
            </p>
          </div>
        </div>
      </section>

      {/* Subtle Backup Notice if overdue */}
      {needsBackupWarning && (
        <button
          type="button"
          onClick={() => onOpenSection('backup')}
          className="w-full text-left bg-amber-50 hover:bg-amber-100/70 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <HardDriveDownload className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900">ব্যাকআপ নেওয়ার সময় হয়েছে</p>
              <p className="text-xs text-amber-800 mt-0.5">
                {settings.lastBackupDate
                  ? `সর্বশেষ ব্যাকআপ: ${formatBnDate(settings.lastBackupDate)}`
                  : 'এখনও কোনো এনক্রিপ্টেড ব্যাকআপ ফাইল সংরক্ষণ করেননি।'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-amber-700 shrink-0" />
        </button>
      )}

      {/* Quick Action Grid — Thumb Friendly */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'নতুন সদস্য',
            sub: `${toBnDigits(metrics.activeMembers)} জন সক্রিয়`,
            icon: UserPlus,
            action: () => onOpenSection('members'),
          },
          {
            label: 'সঞ্চয় লেনদেন',
            sub: 'জমা ও উত্তোলন',
            icon: PiggyBank,
            action: () => onOpenSection('savings'),
          },
          {
            label: 'ঋণ ও কিস্তি',
            sub: `${toBnDigits(metrics.activeLoansCount)}টি চলমান ঋণ`,
            icon: CreditCard,
            action: () => onNavigateTab('loans'),
          },
          {
            label: 'ঋণ ক্যালকুলেটর',
            sub: 'SEBA মুনাফা হিসাব',
            icon: Calculator,
            action: () => onOpenSection('calculator'),
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className="bg-white hover:bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-left flex flex-col gap-3 min-h-[104px] transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#0c2340]">{item.label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{item.sub}</p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Two-column summary on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Upcoming / Due Installments */}
        <section className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-[#0c2340]">আসন্ন ও বকেয়া কিস্তি</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                আজ প্রাপ্য: {formatBDT(metrics.todayDueAmount)} ({toBnDigits(metrics.todayDueList.length)}টি)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('loans')}
              className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              সব দেখুন
            </button>
          </div>
          {upcomingInstallments.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              কোনো বকেয়া বা অপেক্ষমাণ কিস্তি নেই।
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingInstallments.map((inst) => {
                const member = memberMap.get(inst.memberId);
                const samity = samityMap.get(inst.samityId);
                const remaining = Math.max(0, inst.dueAmount - inst.paidAmount);
                const isOverdue = inst.dueDate < today;
                const isToday = inst.dueDate === today;
                return (
                  <div key={inst.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0c2340] truncate">
                        {member?.name ?? 'অজানা সদস্য'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {samity?.name ?? 'সমিতি'} · কিস্তি {toBnDigits(inst.number)} ·{' '}
                        <span className={isOverdue ? 'text-rose-600 font-medium' : isToday ? 'text-teal-700 font-medium' : ''}>
                          {isOverdue ? `বকেয়া (${formatBnDate(inst.dueDate)})` : isToday ? 'আজ' : formatBnDate(inst.dueDate)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickCollect(inst.id)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold tabular-nums shrink-0 transition-colors cursor-pointer"
                    >
                      আদায় {formatBDT(remaining)}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Today's Tasks & Samity Overview */}
        <section className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-[#0c2340]">আজকের কাজ</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {toBnDigits(todayTasks.length)}টি অসমাপ্ত কাজ
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSection('tasks')}
                className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                পরিচালনা
              </button>
            </div>
            {todayTasks.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                আজকের জন্য কোনো বকেয়া কাজ নেই।
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {todayTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="w-full px-5 py-3.5 flex items-center gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-5 h-5 text-slate-300 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#0c2340] truncate">{task.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatBnDate(task.date)}
                        {task.time ? ` · ${toBnDigits(task.time)}` : ''}
                        {task.priority === 'high' ? ' · জরুরি' : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#f0f5fc] text-[#0c2340] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0c2340]">
                  {toBnDigits(data.samities.length)}টি সমিতি · {toBnDigits(data.members.length)} জন সদস্য
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  ক্যালেন্ডার ও রিপোর্ট সব অফলাইনে উপলব্ধ
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenSection('calendar')}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#0c2340] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <CalendarClock className="w-4 h-4" />
              <span>ক্যালেন্ডার</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
