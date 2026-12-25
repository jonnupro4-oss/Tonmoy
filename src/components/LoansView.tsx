import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, CreditCard, Plus, Search, Trash2} from 'lucide-react';
import type {
  AppDataState,
  Frequency,
  Installment,
  Loan,
  ProfitMethod,
} from '../types';
import {buildInstallmentsFromSchedule, calculateLoan} from '../lib/loanCalc';
import {
  formatBDT,
  formatBnDate,
  frequencyLabel,
  generateId,
  installmentStatusLabel,
  loanStatusLabel,
  profitMethodLabel,
  toBnDigits,
  todayISO,
} from '../lib/format';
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

export interface LoanPreset {
  principal: number;
  profitRate: number;
  method: ProfitMethod;
  frequency: Frequency;
  totalInstallments: number;
  firstInstallmentDate: string;
}

interface LoansViewProps {
  data: AppDataState;
  defaultRate: number;
  defaultMethod: ProfitMethod;
  preset?: LoanPreset | null;
  onClearPreset?: () => void;
  focusInstallmentId?: string | null;
  onClearFocusInstallment?: () => void;
  onCreateLoan: (loan: Loan, installments: Installment[]) => Promise<void>;
  onCollectInstallment: (params: {
    installment: Installment;
    amount: number;
    date: string;
    note: string;
  }) => Promise<void>;
  onDeleteLoan: (loanId: string) => Promise<void>;
}

export const LoansView: React.FC<LoansViewProps> = ({
  data,
  defaultRate,
  defaultMethod,
  preset,
  onClearPreset,
  focusInstallmentId,
  onClearFocusInstallment,
  onCreateLoan,
  onCollectInstallment,
  onDeleteLoan,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'overdue' | 'closed'>('all');
  const [newLoanOpen, setNewLoanOpen] = useState(false);
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [collectTarget, setCollectTarget] = useState<Installment | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectDate, setCollectDate] = useState(todayISO());
  const [collectNote, setCollectNote] = useState('');
  const [collectError, setCollectError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Loan | null>(null);

  // New loan form state
  const [memberId, setMemberId] = useState('');
  const [principal, setPrincipal] = useState('20000');
  const [profitRate, setProfitRate] = useState(String(defaultRate));
  const [method, setMethod] = useState<ProfitMethod>(defaultMethod);
  const [frequency, setFrequency] = useState<Frequency>('weekly');
  const [totalInstallments, setTotalInstallments] = useState('46');
  const [disburseDate, setDisburseDate] = useState(todayISO());
  const [firstDate, setFirstDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [purpose, setPurpose] = useState('');
  const [serviceCharge, setServiceCharge] = useState('0');
  const [loanError, setLoanError] = useState('');

  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);
  const samityMap = useMemo(() => new Map(data.samities.map((s) => [s.id, s])), [data.samities]);
  const today = todayISO();

  useEffect(() => {
    if (preset) {
      setPrincipal(String(preset.principal));
      setProfitRate(String(preset.profitRate));
      setMethod(preset.method);
      setFrequency(preset.frequency);
      setTotalInstallments(String(preset.totalInstallments));
      setFirstDate(preset.firstInstallmentDate);
      setMemberId(data.members[0]?.id ?? '');
      setLoanError('');
      setNewLoanOpen(true);
      onClearPreset?.();
    }
  }, [preset, data.members, onClearPreset]);

  useEffect(() => {
    if (focusInstallmentId) {
      const inst = data.installments.find((i) => i.id === focusInstallmentId);
      if (inst) {
        setSelectedLoanId(inst.loanId);
        setCollectTarget(inst);
        setCollectAmount(String(Math.max(0, inst.dueAmount - inst.paidAmount)));
        setCollectDate(todayISO());
        setCollectNote('');
        setCollectError('');
      }
      onClearFocusInstallment?.();
    }
  }, [focusInstallmentId, data.installments, onClearFocusInstallment]);

  const previewCalc = useMemo(
    () =>
      calculateLoan({
        principal: Number(principal) || 0,
        profitRate: Number(profitRate) || 0,
        method,
        frequency,
        totalInstallments: Number(totalInstallments) || 1,
        firstInstallmentDate: firstDate || todayISO(),
      }),
    [principal, profitRate, method, frequency, totalInstallments, firstDate],
  );

  const loanStats = useMemo(() => {
    const map = new Map<string, {paid: number; due: number; overdueCount: number; paidCount: number; totalCount: number}>();
    for (const inst of data.installments) {
      const st = map.get(inst.loanId) ?? {paid: 0, due: 0, overdueCount: 0, paidCount: 0, totalCount: 0};
      st.paid += inst.paidAmount;
      st.due += Math.max(0, inst.dueAmount - inst.paidAmount);
      st.totalCount += 1;
      if (inst.status === 'paid') st.paidCount += 1;
      else if (inst.dueDate < today) st.overdueCount += 1;
      map.set(inst.loanId, st);
    }
    return map;
  }, [data.installments, today]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.loans
      .filter((l) => {
        const st = loanStats.get(l.id);
        const derivedStatus =
          l.status === 'closed' || (st && st.due <= 0)
            ? 'closed'
            : st && st.overdueCount > 0
              ? 'overdue'
              : 'active';
        if (statusFilter !== 'all' && derivedStatus !== statusFilter) return false;
        if (!q) return true;
        const m = memberMap.get(l.memberId);
        const s = samityMap.get(l.samityId);
        return (
          l.loanNo.toLowerCase().includes(q) ||
          (m?.name ?? '').toLowerCase().includes(q) ||
          (s?.name ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.disburseDate.localeCompare(a.disburseDate));
  }, [data.loans, search, statusFilter, loanStats, memberMap, samityMap]);

  const selectedLoan = useMemo(
    () => data.loans.find((l) => l.id === selectedLoanId) ?? null,
    [data.loans, selectedLoanId],
  );

  const selectedInstallments = useMemo(
    () =>
      selectedLoanId
        ? data.installments
            .filter((i) => i.loanId === selectedLoanId)
            .sort((a, b) => a.number - b.number)
        : [],
    [data.installments, selectedLoanId],
  );

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberId) {
      setLoanError('সদস্য নির্বাচন করুন।');
      return;
    }
    const p = Number(principal);
    if (!Number.isFinite(p) || p <= 0) {
      setLoanError('সঠিক ঋণের পরিমাণ দিন।');
      return;
    }
    const member = memberMap.get(memberId);
    const loanId = generateId('loan');
    const loan: Loan = {
      id: loanId,
      loanNo: `LN-${String(data.loans.length + 1).padStart(4, '0')}`,
      memberId,
      samityId: member?.samityId ?? '',
      principal: previewCalc.principal,
      profitRate: previewCalc.profitRate,
      method: previewCalc.method,
      frequency: previewCalc.frequency,
      totalInstallments: previewCalc.totalInstallments,
      profitAmount: previewCalc.profitAmount,
      totalPayable: previewCalc.totalPayable,
      installmentAmount: previewCalc.installmentAmount,
      disburseDate: disburseDate || todayISO(),
      firstInstallmentDate: firstDate || todayISO(),
      serviceCharge: Math.max(0, Number(serviceCharge) || 0),
      purpose: purpose.trim(),
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    const insts = buildInstallmentsFromSchedule(
      previewCalc.schedule,
      loanId,
      loan.memberId,
      loan.samityId,
    );
    await onCreateLoan(loan, insts);
    setNewLoanOpen(false);
    setSelectedLoanId(loanId);
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    const amt = Math.round(Number(collectAmount) || 0);
    const remaining = Math.max(0, collectTarget.dueAmount - collectTarget.paidAmount);
    if (amt <= 0) {
      setCollectError('সঠিক আদায়ের পরিমাণ লিখুন।');
      return;
    }
    if (amt > remaining) {
      setCollectError(`এই কিস্তির সর্বোচ্চ প্রাপ্য ${formatBDT(remaining)}।`);
      return;
    }
    await onCollectInstallment({
      installment: collectTarget,
      amount: amt,
      date: collectDate || todayISO(),
      note: collectNote.trim(),
    });
    setCollectTarget(null);
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="ঋণ ও কিস্তি"
        subtitle={`মোট ${toBnDigits(data.loans.length)}টি ঋণ রেকর্ড`}
        action={
          <button
            type="button"
            disabled={data.members.length === 0}
            onClick={() => {
              setMemberId(data.members[0]?.id ?? '');
              setLoanError('');
              setNewLoanOpen(true);
            }}
            className={primaryBtnCls}
          >
            <Plus className="w-4 h-4" />
            <span>নতুন ঋণ</span>
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ঋণ নং, সদস্য বা সমিতি খুঁজুন..."
            className={`${inputCls} pl-10`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'overdue' | 'closed')}
          className={`${selectCls} sm:w-44`}
        >
          <option value="all">সকল অবস্থা</option>
          <option value="active">চলমান</option>
          <option value="overdue">বকেয়া আছে</option>
          <option value="closed">সম্পন্ন</option>
        </select>
      </div>

      {filteredLoans.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="w-6 h-6" />}
          title="কোনো ঋণের রেকর্ড নেই"
          description={
            data.members.length === 0
              ? 'ঋণ বিতরণ করতে প্রথমে সদস্য নিবন্ধন করুন।'
              : 'নতুন ঋণ বিতরণ করলে কিস্তির সময়সূচি স্বয়ংক্রিয়ভাবে তৈরি হবে।'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredLoans.map((l) => {
            const member = memberMap.get(l.memberId);
            const samity = samityMap.get(l.samityId);
            const st = loanStats.get(l.id) ?? {paid: 0, due: 0, overdueCount: 0, paidCount: 0, totalCount: l.totalInstallments};
            const progress = l.totalPayable > 0 ? Math.min(100, Math.round((st.paid / l.totalPayable) * 100)) : 0;
            const statusText =
              st.due <= 0 ? 'closed' : st.overdueCount > 0 ? 'overdue' : 'active';
            return (
              <article
                key={l.id}
                onClick={() => setSelectedLoanId(l.id)}
                className="bg-white hover:bg-slate-50 rounded-2xl border border-slate-200/80 p-5 space-y-3 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      {l.loanNo} · {frequencyLabel(l.frequency)} ·{' '}
                      <span className={statusText === 'overdue' ? 'text-rose-600 font-semibold' : statusText === 'closed' ? 'text-teal-700 font-semibold' : ''}>
                        {loanStatusLabel(statusText)}
                      </span>
                    </p>
                    <h3 className="text-base font-bold text-[#0c2340] mt-1 truncate">
                      {member?.name ?? 'অজানা সদস্য'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {samity?.name ?? 'সমিতি নেই'} · বিতরণ {formatBnDate(l.disburseDate)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-[#0c2340] tabular-nums">{formatBDT(st.due)}</p>
                    <p className="text-xs text-slate-500">বকেয়া</p>
                  </div>
                </div>

                <div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full transition-all"
                      style={{width: `${progress}%`}}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 mt-1.5 tabular-nums">
                    <span>আদায় {formatBDT(st.paid)} ({toBnDigits(progress)}%)</span>
                    <span>কিস্তি {toBnDigits(st.paidCount)}/{toBnDigits(st.totalCount)}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Loan Detail & Installment Management Sheet */}
      <ModalSheet
        open={Boolean(selectedLoan)}
        onClose={() => setSelectedLoanId(null)}
        title={selectedLoan ? `${selectedLoan.loanNo} — কিস্তি তালিকা` : 'কিস্তি'}
        footer={
          selectedLoan && (
            <button
              type="button"
              onClick={() => setDeleteTarget(selectedLoan)}
              className="w-full min-h-[44px] rounded-xl border border-rose-200 text-rose-600 text-sm font-semibold hover:bg-rose-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>ঋণ রেকর্ড মুছুন</span>
            </button>
          )
        }
      >
        {selectedLoan && (
          <div className="space-y-4">
            <div className="bg-[#0c2340] text-white rounded-xl p-4 space-y-2">
              <p className="text-base font-bold">{memberMap.get(selectedLoan.memberId)?.name ?? 'সদস্য'}</p>
              <p className="text-xs text-slate-300">
                {profitMethodLabel(selectedLoan.method)} · {toBnDigits(selectedLoan.profitRate)}% · {frequencyLabel(selectedLoan.frequency)}
              </p>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs tabular-nums">
                <div>
                  <span className="text-slate-300 block">আসল</span>
                  <span className="font-bold text-sm">{formatBDT(selectedLoan.principal)}</span>
                </div>
                <div>
                  <span className="text-slate-300 block">মুনাফা</span>
                  <span className="font-bold text-sm text-teal-300">{formatBDT(selectedLoan.profitAmount)}</span>
                </div>
                <div>
                  <span className="text-slate-300 block">মোট</span>
                  <span className="font-bold text-sm">{formatBDT(selectedLoan.totalPayable)}</span>
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
              {selectedInstallments.map((inst) => {
                const remaining = Math.max(0, inst.dueAmount - inst.paidAmount);
                const isOverdue = inst.status !== 'paid' && inst.dueDate < today;
                const displayStatus = isOverdue ? 'overdue' : inst.status;
                return (
                  <div key={inst.id} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0c2340]">
                        কিস্তি {toBnDigits(inst.number)} · {formatBnDate(inst.dueDate)}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        প্রাপ্য {formatBDT(inst.dueAmount)} · জমা {formatBDT(inst.paidAmount)} ·{' '}
                        <span
                          className={
                            displayStatus === 'paid'
                              ? 'text-teal-700 font-medium'
                              : displayStatus === 'overdue'
                                ? 'text-rose-600 font-medium'
                                : ''
                          }
                        >
                          {installmentStatusLabel(displayStatus)}
                        </span>
                      </p>
                    </div>
                    {inst.status === 'paid' ? (
                      <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setCollectTarget(inst);
                          setCollectAmount(String(remaining));
                          setCollectDate(todayISO());
                          setCollectNote('');
                          setCollectError('');
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold tabular-nums shrink-0 cursor-pointer"
                      >
                        আদায়
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </ModalSheet>

      {/* Collect Installment Sheet */}
      <ModalSheet
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        title={`কিস্তি ${toBnDigits(collectTarget?.number ?? '')} আদায়`}
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setCollectTarget(null)}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold cursor-pointer"
            >
              বাতিল
            </button>
            <button type="submit" form="collect-form" className={`flex-1 ${primaryBtnCls}`}>
              আদায় নিশ্চিত করুন
            </button>
          </div>
        }
      >
        {collectTarget && (
          <form id="collect-form" onSubmit={handleCollectSubmit} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#f0f5fc] text-sm">
              <p className="font-semibold text-[#0c2340]">
                {memberMap.get(collectTarget.memberId)?.name ?? 'সদস্য'}
              </p>
              <p className="text-xs text-slate-600 mt-1 tabular-nums">
                নির্ধারিত তারিখ: {formatBnDate(collectTarget.dueDate)} · বাকি আছে:{' '}
                {formatBDT(Math.max(0, collectTarget.dueAmount - collectTarget.paidAmount))}
              </p>
            </div>
            {collectError && <p className="text-xs text-rose-600 font-medium">{collectError}</p>}
            <Field label="আদায়ের পরিমাণ (৳)" required>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={collectAmount}
                onChange={(e) => setCollectAmount(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="তারিখ" required>
              <input
                type="date"
                value={collectDate}
                onChange={(e) => setCollectDate(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="মন্তব্য (ঐচ্ছিক)">
              <input
                type="text"
                value={collectNote}
                onChange={(e) => setCollectNote(e.target.value)}
                placeholder="নগদ আদায় / আংশিক কিস্তি"
                className={inputCls}
              />
            </Field>
          </form>
        )}
      </ModalSheet>

      {/* Create New Loan Sheet */}
      <ModalSheet
        open={newLoanOpen}
        onClose={() => setNewLoanOpen(false)}
        title="নতুন ঋণ বিতরণ"
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setNewLoanOpen(false)}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold cursor-pointer"
            >
              বাতিল
            </button>
            <button type="submit" form="new-loan-form" className={`flex-1 ${primaryBtnCls}`}>
              ঋণ বিতরণ করুন
            </button>
          </div>
        }
      >
        <form id="new-loan-form" onSubmit={handleCreateLoan} className="space-y-4">
          {loanError && <p className="text-xs text-rose-600 font-medium">{loanError}</p>}
          <Field label="সদস্য নির্বাচন" required>
            <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className={selectCls}>
              {data.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({samityMap.get(m.samityId)?.name ?? 'ব্যক্তিগত'})
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="আসল পরিমাণ (৳)" required>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="মুনাফার হার (%)">
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                value={profitRate}
                onChange={(e) => setProfitRate(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="পদ্ধতি">
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as ProfitMethod)}
                className={selectCls}
              >
                <option value="flat">সমান হার (ফ্ল্যাট)</option>
                <option value="reducing">ক্রমহ্রাসমান</option>
              </select>
            </Field>
            <Field label="কিস্তির ধরন">
              <select
                value={frequency}
                onChange={(e) => {
                  const f = e.target.value as Frequency;
                  setFrequency(f);
                  if (f === 'weekly') setTotalInstallments('46');
                  else if (f === 'biweekly') setTotalInstallments('24');
                  else setTotalInstallments('12');
                }}
                className={selectCls}
              >
                <option value="weekly">সাপ্তাহিক</option>
                <option value="biweekly">পাক্ষিক</option>
                <option value="monthly">মাসিক</option>
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="মোট কিস্তি সংখ্যা">
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={totalInstallments}
                onChange={(e) => setTotalInstallments(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="সার্ভিস চার্জ (৳)">
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={serviceCharge}
                onChange={(e) => setServiceCharge(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="বিতরণের তারিখ">
              <input
                type="date"
                value={disburseDate}
                onChange={(e) => setDisburseDate(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="প্রথম কিস্তির তারিখ">
              <input
                type="date"
                value={firstDate}
                onChange={(e) => setFirstDate(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="ঋণের উদ্দেশ্য">
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="ব্যবসা, কৃষি, গবাদিপশু ইত্যাদি"
              className={inputCls}
            />
          </Field>

          <div className="bg-[#f0f5fc] rounded-xl p-4 grid grid-cols-3 gap-2 text-xs tabular-nums">
            <div>
              <span className="text-slate-500 block">মোট মুনাফা</span>
              <span className="font-bold text-teal-700 text-sm">{formatBDT(previewCalc.profitAmount)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">মোট পরিশোধযোগ্য</span>
              <span className="font-bold text-[#0c2340] text-sm">{formatBDT(previewCalc.totalPayable)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">প্রতি কিস্তি</span>
              <span className="font-bold text-[#0c2340] text-sm">{formatBDT(previewCalc.installmentAmount)}</span>
            </div>
          </div>
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="ঋণ রেকর্ড মুছে ফেলবেন?"
        message={`${deleteTarget?.loanNo ?? ''} এবং এর সকল কিস্তির তালিকা স্থায়ীভাবে মুছে ফেলা হবে।`}
        confirmLabel="মুছে ফেলুন"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteLoan(deleteTarget.id);
            setSelectedLoanId(null);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
