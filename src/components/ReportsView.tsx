import React, {useMemo, useState} from 'react';
import {Download, FileSpreadsheet} from 'lucide-react';
import type {AppDataState} from '../types';
import {exportDatasetCSV, exportExcelWorkbook} from '../lib/exportUtils';
import {formatBDT, toBnDigits, todayISO} from '../lib/format';
import {navyBtnCls, primaryBtnCls, secondaryBtnCls, SectionHeader, selectCls} from './UI';

interface ReportsViewProps {
  data: AppDataState;
  onBack?: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({data, onBack}) => {
  const [samityFilter, setSamityFilter] = useState('all');
  const [exportMsg, setExportMsg] = useState('');
  const today = todayISO();

  const report = useMemo(() => {
    const members = data.members.filter(
      (m) => samityFilter === 'all' || m.samityId === samityFilter,
    );
    const memberIds = new Set(members.map((m) => m.id));
    const savings = data.savings.filter(
      (s) => samityFilter === 'all' || s.samityId === samityFilter || memberIds.has(s.memberId),
    );
    const loans = data.loans.filter(
      (l) => samityFilter === 'all' || l.samityId === samityFilter || memberIds.has(l.memberId),
    );
    const installments = data.installments.filter(
      (i) => samityFilter === 'all' || i.samityId === samityFilter || memberIds.has(i.memberId),
    );

    const totalDeposit = savings
      .filter((s) => s.type === 'deposit')
      .reduce((sum, s) => sum + s.amount, 0);
    const totalWithdrawal = savings
      .filter((s) => s.type === 'withdrawal')
      .reduce((sum, s) => sum + s.amount, 0);
    const totalDisbursed = loans.reduce((sum, l) => sum + l.principal, 0);
    const totalExpectedProfit = loans.reduce((sum, l) => sum + l.profitAmount, 0);
    const totalPayable = loans.reduce((sum, l) => sum + l.totalPayable, 0);
    const totalCollected = installments.reduce((sum, i) => sum + i.paidAmount, 0);
    const totalDue = installments
      .filter((i) => i.status !== 'paid')
      .reduce((sum, i) => sum + Math.max(0, i.dueAmount - i.paidAmount), 0);
    const overdueInstallments = installments.filter(
      (i) => i.status !== 'paid' && i.dueDate < today,
    );
    const overdueAmount = overdueInstallments.reduce(
      (sum, i) => sum + Math.max(0, i.dueAmount - i.paidAmount),
      0,
    );
    const recoveryRate =
      totalPayable > 0 ? Math.min(100, Math.round((totalCollected / totalPayable) * 100)) : 0;

    return {
      membersCount: members.length,
      activeLoansCount: loans.filter((l) => l.status !== 'closed').length,
      totalDeposit,
      totalWithdrawal,
      netSavings: totalDeposit - totalWithdrawal,
      totalDisbursed,
      totalExpectedProfit,
      totalPayable,
      totalCollected,
      totalDue,
      overdueCount: overdueInstallments.length,
      overdueAmount,
      recoveryRate,
    };
  }, [data, samityFilter, today]);

  const samityBreakdown = useMemo(() => {
    return data.samities.map((s) => {
      const members = data.members.filter((m) => m.samityId === s.id).length;
      const savings = data.savings
        .filter((t) => t.samityId === s.id)
        .reduce((sum, t) => sum + (t.type === 'deposit' ? t.amount : -t.amount), 0);
      const due = data.installments
        .filter((i) => i.samityId === s.id && i.status !== 'paid')
        .reduce((sum, i) => sum + Math.max(0, i.dueAmount - i.paidAmount), 0);
      const overdue = data.installments
        .filter((i) => i.samityId === s.id && i.status !== 'paid' && i.dueDate < today)
        .reduce((sum, i) => sum + Math.max(0, i.dueAmount - i.paidAmount), 0);
      return {id: s.id, name: s.name, members, savings, due, overdue};
    });
  }, [data, today]);

  const notifyExport = (msg: string) => {
    setExportMsg(msg);
    window.setTimeout(() => setExportMsg(''), 3500);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="রিপোর্ট ও এক্সপোর্ট"
        subtitle="সমস্ত হিসাব স্থানীয় IndexedDB থেকে তাৎক্ষণিক প্রস্তুত"
        onBack={onBack}
      />

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <select
          value={samityFilter}
          onChange={(e) => setSamityFilter(e.target.value)}
          className={`${selectCls} sm:w-64`}
        >
          <option value="all">সকল সমিতির সমন্বিত রিপোর্ট</option>
          {data.samities.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      {/* Main Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {label: 'মোট সদস্য', value: `${toBnDigits(report.membersCount)} জন`, accent: false},
          {label: 'নিট সঞ্চয় স্থিতি', value: formatBDT(report.netSavings), accent: true},
          {label: 'বিতরণকৃত আসল ঋণ', value: formatBDT(report.totalDisbursed), accent: false},
          {label: 'প্রত্যাশিত মুনাফা', value: formatBDT(report.totalExpectedProfit), accent: true},
          {label: 'মোট আদায়কৃত কিস্তি', value: formatBDT(report.totalCollected), accent: true},
          {label: 'মোট অবশিষ্ট বকেয়া', value: formatBDT(report.totalDue), accent: false},
          {label: 'মেয়াদোত্তীর্ণ বকেয়া', value: `${formatBDT(report.overdueAmount)} (${toBnDigits(report.overdueCount)}টি)`, accent: false},
          {label: 'আদায়ের হার', value: `${toBnDigits(report.recoveryRate)}%`, accent: true},
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className={`text-base sm:text-lg font-bold tabular-nums mt-1 ${card.accent ? 'text-teal-700' : 'text-[#0c2340]'}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Samity Breakdown Table */}
      <section className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-[#0c2340]">সমিতিভিত্তিক সারসংক্ষেপ</h3>
        </div>
        {samityBreakdown.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 text-center">কোনো সমিতির তথ্য নেই।</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4 font-semibold">সমিতি</th>
                  <th className="py-3 px-4 font-semibold text-right">সদস্য</th>
                  <th className="py-3 px-4 font-semibold text-right">সঞ্চয়</th>
                  <th className="py-3 px-4 font-semibold text-right">বকেয়া ঋণ</th>
                  <th className="py-3 px-4 font-semibold text-right">মেয়াদোত্তীর্ণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {samityBreakdown.map((row) => (
                  <tr key={row.id}>
                    <td className="py-3 px-4 font-semibold text-[#0c2340]">{row.name}</td>
                    <td className="py-3 px-4 text-right text-slate-600">{toBnDigits(row.members)}</td>
                    <td className="py-3 px-4 text-right text-teal-700 font-medium">{formatBDT(row.savings)}</td>
                    <td className="py-3 px-4 text-right text-[#0c2340] font-medium">{formatBDT(row.due)}</td>
                    <td className={`py-3 px-4 text-right font-medium ${row.overdue > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                      {formatBDT(row.overdue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Excel & CSV Exports */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#0c2340]">CSV ও Excel এক্সপোর্ট</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            সকল ফাইল UTF-8 বাংলা সমর্থনসহ সরাসরি আপনার ফোনে ডাউনলোড হবে। কোনো তথ্য সার্ভারে পাঠানো হয় না।
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => {
              exportExcelWorkbook(data);
              notifyExport('Excel-সামঞ্জস্যপূর্ণ সম্পূর্ণ রিপোর্ট (.xls) ডাউনলোড শুরু হয়েছে।');
            }}
            className={`flex-1 ${navyBtnCls}`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>সম্পূর্ণ Excel রিপোর্ট (.xls)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportDatasetCSV(data, 'members');
              notifyExport('সদস্য তালিকা CSV ডাউনলোড হয়েছে।');
            }}
            className={`flex-1 ${primaryBtnCls}`}
          >
            <Download className="w-4 h-4" />
            <span>সদস্য CSV</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {([
            ['samities', 'সমিতি CSV'],
            ['savings', 'সঞ্চয় CSV'],
            ['loans', 'ঋণ CSV'],
            ['payments', 'আদায় CSV'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                exportDatasetCSV(data, key);
                notifyExport(`${label} ডাউনলোড হয়েছে।`);
              }}
              className={secondaryBtnCls}
            >
              <Download className="w-4 h-4 text-teal-600" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {exportMsg && (
          <p className="text-xs text-teal-700 font-medium bg-teal-50 border border-teal-200 rounded-xl p-3">
            {exportMsg}
          </p>
        )}
      </section>
    </div>
  );
};
