import React, {useMemo, useState} from 'react';
import {PiggyBank, Plus, Search, Trash2} from 'lucide-react';
import type {AppDataState, SavingsTransaction, SavingsType} from '../types';
import {formatBDT, formatBnDate, generateId, generateReceiptNo, toBnDigits, todayISO} from '../lib/format';
import {
  ConfirmDialog,
  EmptyState,
  Field,
  inputCls,
  ModalSheet,
  primaryBtnCls,
  SectionHeader,
  selectCls,
} from './UI';

interface SavingsViewProps {
  data: AppDataState;
  onBack?: () => void;
  onAddSavings: (tx: SavingsTransaction, receiptNo: string) => Promise<void>;
  onDeleteSavings: (id: string) => Promise<void>;
}

export const SavingsView: React.FC<SavingsViewProps> = ({
  data,
  onBack,
  onAddSavings,
  onDeleteSavings,
}) => {
  const [tab, setTab] = useState<'ledger' | 'balances'>('ledger');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SavingsType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [txType, setTxType] = useState<SavingsType>('deposit');
  const [memberId, setMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SavingsTransaction | null>(null);

  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);
  const samityMap = useMemo(() => new Map(data.samities.map((s) => [s.id, s])), [data.samities]);

  const totals = useMemo(() => {
    let deposit = 0;
    let withdrawal = 0;
    for (const t of data.savings) {
      if (t.type === 'deposit') deposit += t.amount;
      else withdrawal += t.amount;
    }
    return {deposit, withdrawal, balance: deposit - withdrawal};
  }, [data.savings]);

  const balanceByMember = useMemo(() => {
    const map = new Map<string, {deposit: number; withdrawal: number; balance: number}>();
    for (const t of data.savings) {
      const prev = map.get(t.memberId) ?? {deposit: 0, withdrawal: 0, balance: 0};
      if (t.type === 'deposit') prev.deposit += t.amount;
      else prev.withdrawal += t.amount;
      prev.balance = prev.deposit - prev.withdrawal;
      map.set(t.memberId, prev);
    }
    return map;
  }, [data.savings]);

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.savings
      .filter((t) => {
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (!q) return true;
        const m = memberMap.get(t.memberId);
        const s = samityMap.get(t.samityId);
        return (
          (m?.name ?? '').toLowerCase().includes(q) ||
          (s?.name ?? '').toLowerCase().includes(q) ||
          t.note.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [data.savings, search, typeFilter, memberMap, samityMap]);

  const openModal = (defaultType: SavingsType = 'deposit') => {
    setTxType(defaultType);
    setMemberId(data.members[0]?.id ?? '');
    setAmount('');
    setDate(todayISO());
    setNote('');
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!memberId) {
      setError('একজন সদস্য নির্বাচন করুন।');
      return;
    }
    if (!Number.isFinite(num) || num <= 0) {
      setError('সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }
    const memberBalance = balanceByMember.get(memberId)?.balance ?? 0;
    if (txType === 'withdrawal' && num > memberBalance) {
      setError(`সদস্যের বর্তমান স্থিতি ${formatBDT(memberBalance)}। এর বেশি উত্তোলন সম্ভব নয়।`);
      return;
    }
    const member = memberMap.get(memberId);
    const tx: SavingsTransaction = {
      id: generateId('sav'),
      memberId,
      samityId: member?.samityId ?? '',
      type: txType,
      amount: Math.round(num),
      date: date || todayISO(),
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
    await onAddSavings(tx, generateReceiptNo());
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="সঞ্চয় ব্যবস্থাপনা"
        subtitle={`মোট স্থিতি ${formatBDT(totals.balance)}`}
        onBack={onBack}
        action={
          <button
            type="button"
            onClick={() => openModal('deposit')}
            disabled={data.members.length === 0}
            className={primaryBtnCls}
          >
            <Plus className="w-4 h-4" />
            <span>নতুন এন্ট্রি</span>
          </button>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
          <p className="text-xs text-slate-500">মোট জমা</p>
          <p className="text-base sm:text-lg font-bold text-teal-700 tabular-nums mt-1">
            {formatBDT(totals.deposit)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
          <p className="text-xs text-slate-500">মোট উত্তোলন</p>
          <p className="text-base sm:text-lg font-bold text-rose-600 tabular-nums mt-1">
            {formatBDT(totals.withdrawal)}
          </p>
        </div>
        <div className="bg-[#0c2340] text-white rounded-2xl p-4">
          <p className="text-xs text-slate-300">নিট স্থিতি</p>
          <p className="text-base sm:text-lg font-bold tabular-nums mt-1">
            {formatBDT(totals.balance)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setTab('ledger')}
          className={`flex-1 sm:flex-initial min-h-[42px] px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            tab === 'ledger' ? 'bg-white text-[#0c2340] shadow-xs' : 'text-slate-600'
          }`}
        >
          লেনদেন ইতিহাস
        </button>
        <button
          type="button"
          onClick={() => setTab('balances')}
          className={`flex-1 sm:flex-initial min-h-[42px] px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            tab === 'balances' ? 'bg-white text-[#0c2340] shadow-xs' : 'text-slate-600'
          }`}
        >
          সদস্যভিত্তিক স্থিতি
        </button>
      </div>

      {tab === 'ledger' ? (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="সদস্য বা সমিতির নাম..."
                className={`${inputCls} pl-10`}
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | SavingsType)}
              className={`${selectCls} sm:w-44`}
            >
              <option value="all">সকল ধরন</option>
              <option value="deposit">শুধু জমা</option>
              <option value="withdrawal">শুধু উত্তোলন</option>
            </select>
          </div>

          {filteredTx.length === 0 ? (
            <EmptyState
              icon={<PiggyBank className="w-6 h-6" />}
              title="কোনো সঞ্চয় লেনদেন নেই"
              description={
                data.members.length === 0
                  ? 'প্রথমে অন্তত একজন সদস্য নিবন্ধন করুন, তারপর সঞ্চয় জমা বা উত্তোলন করুন।'
                  : 'নতুন জমা বা উত্তোলন এন্ট্রি করতে উপরের বাটনে ট্যাপ করুন।'
              }
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
              {filteredTx.map((t) => {
                const member = memberMap.get(t.memberId);
                const samity = samityMap.get(t.samityId);
                return (
                  <div key={t.id} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0c2340] truncate">
                        {member?.name ?? 'অজানা সদস্য'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {formatBnDate(t.date)} · {samity?.name ?? 'সমিতি'} · {t.type === 'deposit' ? 'জমা' : 'উত্তোলন'}
                        {t.note ? ` · ${t.note}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          t.type === 'deposit' ? 'text-teal-700' : 'text-rose-600'
                        }`}
                      >
                        {t.type === 'deposit' ? '+' : '-'}{formatBDT(t.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        aria-label="লেনদেন মুছুন"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
          {data.members.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">কোনো সদস্য নেই।</div>
          ) : (
            data.members.map((m) => {
              const info = balanceByMember.get(m.id) ?? {deposit: 0, withdrawal: 0, balance: 0};
              const samity = samityMap.get(m.samityId);
              return (
                <div key={m.id} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0c2340] truncate">{m.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {samity?.name ?? 'সমিতি নেই'} · জমা {formatBDT(info.deposit)} · উত্তোলন {formatBDT(info.withdrawal)}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-[#0c2340] tabular-nums shrink-0">
                    {formatBDT(info.balance)}
                  </p>
                </div>
              );
            })
          )}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="সঞ্চয় লেনদেন"
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold cursor-pointer"
            >
              বাতিল
            </button>
            <button type="submit" form="savings-form" className={`flex-1 ${primaryBtnCls}`}>
              সংরক্ষণ করুন
            </button>
          </div>
        }
      >
        <form id="savings-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setTxType('deposit')}
              className={`flex-1 min-h-[42px] rounded-lg text-sm font-semibold cursor-pointer ${
                txType === 'deposit' ? 'bg-teal-600 text-white' : 'text-slate-600'
              }`}
            >
              সঞ্চয় জমা
            </button>
            <button
              type="button"
              onClick={() => setTxType('withdrawal')}
              className={`flex-1 min-h-[42px] rounded-lg text-sm font-semibold cursor-pointer ${
                txType === 'withdrawal' ? 'bg-rose-600 text-white' : 'text-slate-600'
              }`}
            >
              উত্তোলন
            </button>
          </div>

          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

          <Field label="সদস্য নির্বাচন" required>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className={selectCls}
            >
              {data.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({formatBDT(balanceByMember.get(m.id)?.balance ?? 0)})
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="পরিমাণ (৳)" required>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="যেমন: ৫০০"
                className={inputCls}
              />
            </Field>
            <Field label="তারিখ" required>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="মন্তব্য (ঐচ্ছিক)">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="সাপ্তাহিক সঞ্চয় বা বিবরণ"
              className={inputCls}
            />
          </Field>
          {memberId && (
            <p className="text-xs text-slate-500">
              বর্তমান স্থিতি: {formatBDT(balanceByMember.get(memberId)?.balance ?? 0)} ·{' '}
              {toBnDigits(data.savings.filter((s) => s.memberId === memberId).length)}টি পূর্ববর্তী লেনদেন
            </p>
          )}
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="লেনদেন মুছে ফেলবেন?"
        message={`${formatBDT(deleteTarget?.amount ?? 0)} টাকার এই সঞ্চয় লেনদেনটি মুছে ফেলবেন?`}
        confirmLabel="মুছে ফেলুন"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await onDeleteSavings(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
