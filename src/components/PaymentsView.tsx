import React, {useMemo, useState} from 'react';
import {Receipt, Search} from 'lucide-react';
import type {AppDataState, Payment} from '../types';
import {formatBDT, formatBnDate, toBnDigits} from '../lib/format';
import {EmptyState, inputCls, SectionHeader, selectCls} from './UI';

interface PaymentsViewProps {
  data: AppDataState;
  onBack?: () => void;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({data, onBack}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | Payment['category']>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);
  const samityMap = useMemo(() => new Map(data.samities.map((s) => [s.id, s])), [data.samities]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.payments
      .filter((p) => {
        if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
        if (fromDate && p.date < fromDate) return false;
        if (toDate && p.date > toDate) return false;
        if (!q) return true;
        const m = memberMap.get(p.memberId);
        const s = samityMap.get(p.samityId);
        return (
          p.receiptNo.toLowerCase().includes(q) ||
          (m?.name ?? '').toLowerCase().includes(q) ||
          (s?.name ?? '').toLowerCase().includes(q) ||
          p.note.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [data.payments, search, categoryFilter, fromDate, toDate, memberMap, samityMap]);

  const totalIn = useMemo(
    () =>
      filtered
        .filter((p) => p.category !== 'savings_withdrawal')
        .reduce((sum, p) => sum + p.amount, 0),
    [filtered],
  );
  const totalOut = useMemo(
    () =>
      filtered
        .filter((p) => p.category === 'savings_withdrawal')
        .reduce((sum, p) => sum + p.amount, 0),
    [filtered],
  );

  const labelFor = (cat: Payment['category']) => {
    if (cat === 'installment') return 'কিস্তি আদায়';
    if (cat === 'savings_deposit') return 'সঞ্চয় জমা';
    if (cat === 'savings_withdrawal') return 'সঞ্চয় উত্তোলন';
    return 'ফি';
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="পেমেন্ট ও আদায় ইতিহাস"
        subtitle={`${toBnDigits(filtered.length)}টি লেনদেন`}
        onBack={onBack}
      />

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
          <p className="text-xs text-slate-500">মোট আদায়/জমা</p>
          <p className="text-lg font-bold text-teal-700 tabular-nums mt-1">{formatBDT(totalIn)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
          <p className="text-xs text-slate-500">মোট উত্তোলন</p>
          <p className="text-lg font-bold text-rose-600 tabular-nums mt-1">{formatBDT(totalOut)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="রসিদ নং, সদস্য বা সমিতি..."
            className={`${inputCls} pl-10`}
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | Payment['category'])}
          className={selectCls}
        >
          <option value="all">সকল লেনদেন</option>
          <option value="installment">কিস্তি আদায়</option>
          <option value="savings_deposit">সঞ্চয় জমা</option>
          <option value="savings_withdrawal">সঞ্চয় উত্তোলন</option>
          <option value="fee">ফি</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="শুরুর তারিখ"
            className={`${inputCls} px-2 text-xs`}
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="শেষ তারিখ"
            className={`${inputCls} px-2 text-xs`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Receipt className="w-6 h-6" />}
          title="কোনো পেমেন্ট ইতিহাস নেই"
          description="সঞ্চয় বা কিস্তি আদায় করলে এখানে রসিদসহ সম্পূর্ণ ইতিহাস দেখাবে।"
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
          {filtered.map((p) => {
            const isOut = p.category === 'savings_withdrawal';
            return (
              <div key={p.id} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0c2340] truncate">
                    {memberMap.get(p.memberId)?.name ?? 'সদস্য'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {p.receiptNo} · {labelFor(p.category)} · {formatBnDate(p.date)}
                  </p>
                  {p.note && <p className="text-xs text-slate-400 mt-0.5 truncate">{p.note}</p>}
                </div>
                <p
                  className={`text-sm font-bold tabular-nums shrink-0 ${
                    isOut ? 'text-rose-600' : 'text-teal-700'
                  }`}
                >
                  {isOut ? '-' : '+'}{formatBDT(p.amount)}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
