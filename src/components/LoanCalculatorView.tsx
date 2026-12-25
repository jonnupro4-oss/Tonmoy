import React, {useMemo, useState} from 'react';
import {ArrowRight, Calculator} from 'lucide-react';
import type {Frequency, ProfitMethod} from '../types';
import {calculateLoan} from '../lib/loanCalc';
import {
  formatBDT,
  formatBnDate,
  frequencyLabel,
  profitMethodLabel,
  toBnDigits,
  todayISO,
} from '../lib/format';
import {Field, inputCls, primaryBtnCls, SectionHeader, selectCls} from './UI';

interface LoanCalculatorViewProps {
  defaultRate?: number;
  defaultMethod?: ProfitMethod;
  onBack?: () => void;
  onDisbursePreset?: (preset: {
    principal: number;
    profitRate: number;
    method: ProfitMethod;
    frequency: Frequency;
    totalInstallments: number;
    firstInstallmentDate: string;
  }) => void;
}

export const LoanCalculatorView: React.FC<LoanCalculatorViewProps> = ({
  defaultRate = 12.5,
  defaultMethod = 'flat',
  onBack,
  onDisbursePreset,
}) => {
  const [principal, setPrincipal] = useState('25000');
  const [profitRate, setProfitRate] = useState(String(defaultRate));
  const [method, setMethod] = useState<ProfitMethod>(defaultMethod);
  const [frequency, setFrequency] = useState<Frequency>('weekly');
  const [totalInstallments, setTotalInstallments] = useState('46');
  const [firstDate, setFirstDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [serviceFeeRate, setServiceFeeRate] = useState('0');
  const [showFullSchedule, setShowFullSchedule] = useState(false);

  const calc = useMemo(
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

  const serviceFee = Math.round(((Number(principal) || 0) * (Number(serviceFeeRate) || 0)) / 100);
  const visibleRows = showFullSchedule ? calc.schedule : calc.schedule.slice(0, 12);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="SEBA ঋণ ও মুনাফা ক্যালকুলেটর"
        subtitle="সম্পূর্ণ অফলাইন হিসাব · ফ্ল্যাট ও ক্রমহ্রাসমান পদ্ধতি"
        onBack={onBack}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Inputs */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-center gap-2 text-[#0c2340]">
            <Calculator className="w-5 h-5 text-teal-600" />
            <h3 className="text-base font-bold">ঋণের তথ্য দিন</h3>
          </div>

          <Field label="আসল ঋণের পরিমাণ (৳)">
            <input
              type="number"
              inputMode="numeric"
              min="0"
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
              className={inputCls}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="মুনাফার হার (%) বার্ষিক">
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
            <Field label="সার্ভিস/ভর্তি ফি (%)">
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                value={serviceFeeRate}
                onChange={(e) => setServiceFeeRate(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="মুনাফা হিসাবের পদ্ধতি">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              {(['flat', 'reducing'] as ProfitMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    method === m ? 'bg-[#0c2340] text-white' : 'text-slate-600'
                  }`}
                >
                  {profitMethodLabel(m)}
                </button>
              ))}
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-3">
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
            <Field label="মোট কিস্তি সংখ্যা">
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="120"
                value={totalInstallments}
                onChange={(e) => setTotalInstallments(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="প্রথম কিস্তির তারিখ">
            <input
              type="date"
              value={firstDate}
              onChange={(e) => setFirstDate(e.target.value)}
              className={inputCls}
            />
          </Field>

          {onDisbursePreset && (
            <button
              type="button"
              onClick={() =>
                onDisbursePreset({
                  principal: Number(principal) || 0,
                  profitRate: Number(profitRate) || 0,
                  method,
                  frequency,
                  totalInstallments: Number(totalInstallments) || 1,
                  firstInstallmentDate: firstDate || todayISO(),
                })
              }
              className={`w-full ${primaryBtnCls}`}
            >
              <span>এই হিসাবে নতুন ঋণ বিতরণ করুন</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </section>

        {/* Results & Schedule */}
        <section className="lg:col-span-7 space-y-4">
          <div className="bg-[#0c2340] text-white rounded-2xl p-5 sm:p-6">
            <p className="text-xs text-teal-300">
              {profitMethodLabel(calc.method)} · {frequencyLabel(calc.frequency)} · {toBnDigits(calc.totalInstallments)} কিস্তি (প্রায় {toBnDigits(calc.durationMonths)} মাস)
            </p>
            <div className="mt-4">
              <p className="text-xs text-slate-300">প্রতি কিস্তির পরিমাণ</p>
              <p className="text-3xl font-bold tabular-nums text-white mt-1">
                {formatBDT(calc.installmentAmount)}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 mt-5 pt-4 border-t border-white/10">
              <div>
                <p className="text-xs text-slate-300">আসল টাকা</p>
                <p className="text-base font-bold tabular-nums mt-0.5">{formatBDT(calc.principal)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-300">মোট মুনাফা</p>
                <p className="text-base font-bold tabular-nums text-teal-300 mt-0.5">
                  {formatBDT(calc.profitAmount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-300">মোট পরিশোধযোগ্য</p>
                <p className="text-base font-bold tabular-nums mt-0.5">{formatBDT(calc.totalPayable)}</p>
              </div>
            </div>
            {serviceFee > 0 && (
              <p className="text-xs text-slate-300 mt-3 pt-3 border-t border-white/10">
                আলাদা সার্ভিস/ভর্তি ফি: {formatBDT(serviceFee)} · নিট হাতে পাওয়া যাবে: {formatBDT(Math.max(0, calc.principal - serviceFee))}
              </p>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0c2340]">কিস্তির সময়সূচি</h3>
              <span className="text-xs text-slate-500">মোট {toBnDigits(calc.schedule.length)}টি কিস্তি</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-100">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">নং</th>
                    <th className="py-2.5 px-3 font-semibold">তারিখ</th>
                    <th className="py-2.5 px-3 font-semibold text-right">আসল</th>
                    <th className="py-2.5 px-3 font-semibold text-right">মুনাফা</th>
                    <th className="py-2.5 px-3 font-semibold text-right">মোট কিস্তি</th>
                    <th className="py-2.5 px-3 font-semibold text-right">অবশিষ্ট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {visibleRows.map((row) => (
                    <tr key={row.number} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-medium text-[#0c2340]">{toBnDigits(row.number)}</td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{formatBnDate(row.dueDate)}</td>
                      <td className="py-2.5 px-3 text-right text-slate-700">{formatBDT(row.principalPart)}</td>
                      <td className="py-2.5 px-3 text-right text-teal-700">{formatBDT(row.profitPart)}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#0c2340]">{formatBDT(row.dueAmount)}</td>
                      <td className="py-2.5 px-3 text-right text-slate-500">{formatBDT(row.remainingBalance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {calc.schedule.length > 12 && (
              <div className="p-3 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={() => setShowFullSchedule((v) => !v)}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-teal-700 hover:bg-teal-50 cursor-pointer"
                >
                  {showFullSchedule
                    ? 'সংক্ষিপ্ত তালিকা দেখুন'
                    : `সকল ${toBnDigits(calc.schedule.length)}টি কিস্তি দেখুন`}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
