import React, {useMemo, useState} from 'react';
import {Building2, Edit2, Plus, Search, Trash2, Users} from 'lucide-react';
import type {AppDataState, Samity} from '../types';
import {formatBDT, generateId, MEETING_DAYS, toBnDigits} from '../lib/format';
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

interface SamitiesViewProps {
  data: AppDataState;
  onSaveSamity: (samity: Samity) => Promise<void>;
  onDeleteSamity: (id: string) => Promise<void>;
  onOpenMembersForSamity: (samityId: string) => void;
}

const emptyForm = (): Omit<Samity, 'id' | 'createdAt'> => ({
  code: '',
  name: '',
  village: '',
  meetingDay: 'শনিবার',
  meetingTime: '09:30',
  leaderName: '',
  leaderPhone: '',
  notes: '',
});

export const SamitiesView: React.FC<SamitiesViewProps> = ({
  data,
  onSaveSamity,
  onDeleteSamity,
  onOpenMembersForSamity,
}) => {
  const [search, setSearch] = useState('');
  const [dayFilter, setDayFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Samity | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Samity | null>(null);

  const statsBySamity = useMemo(() => {
    const map = new Map<string, {members: number; savings: number; activeLoans: number}>();
    for (const s of data.samities) {
      map.set(s.id, {members: 0, savings: 0, activeLoans: 0});
    }
    for (const m of data.members) {
      const st = map.get(m.samityId);
      if (st) st.members += 1;
    }
    for (const t of data.savings) {
      const st = map.get(t.samityId);
      if (st) st.savings += t.type === 'deposit' ? t.amount : -t.amount;
    }
    for (const l of data.loans) {
      if (l.status === 'closed') continue;
      const st = map.get(l.samityId);
      if (st) st.activeLoans += 1;
    }
    return map;
  }, [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.samities
      .filter((s) => {
        if (dayFilter !== 'all' && s.meetingDay !== dayFilter) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          s.village.toLowerCase().includes(q) ||
          s.leaderName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data.samities, search, dayFilter]);

  const openAdd = () => {
    setEditing(null);
    const nextCode = `SM-${String(data.samities.length + 1).padStart(3, '0')}`;
    setForm({...emptyForm(), code: nextCode});
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (s: Samity) => {
    setEditing(s);
    setForm({
      code: s.code,
      name: s.name,
      village: s.village,
      meetingDay: s.meetingDay,
      meetingTime: s.meetingTime,
      leaderName: s.leaderName,
      leaderPhone: s.leaderPhone,
      notes: s.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('সমিতির নাম আবশ্যক।');
      return;
    }
    const record: Samity = {
      id: editing?.id ?? generateId('samity'),
      code: form.code.trim() || `SM-${String(data.samities.length + 1).padStart(3, '0')}`,
      name: form.name.trim(),
      village: form.village.trim(),
      meetingDay: form.meetingDay,
      meetingTime: form.meetingTime,
      leaderName: form.leaderName.trim(),
      leaderPhone: form.leaderPhone.trim(),
      notes: form.notes.trim(),
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    };
    await onSaveSamity(record);
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="সমিতি পরিচালনা"
        subtitle={`মোট ${toBnDigits(data.samities.length)}টি সমিতি নিবন্ধিত`}
        action={
          <button type="button" onClick={openAdd} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            <span>নতুন সমিতি</span>
          </button>
        }
      />

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="সমিতির নাম, কোড বা গ্রাম খুঁজুন..."
            className={`${inputCls} pl-10`}
          />
        </div>
        <select
          value={dayFilter}
          onChange={(e) => setDayFilter(e.target.value)}
          className={`${selectCls} sm:w-44`}
          aria-label="সভার দিন অনুযায়ী ফিল্টার"
        >
          <option value="all">সকল সভার দিন</option>
          {MEETING_DAYS.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="w-6 h-6" />}
          title="কোনো সমিতি পাওয়া যায়নি"
          description={
            data.samities.length === 0
              ? 'সদস্য নিবন্ধন ও সঞ্চয়-ঋণ হিসাব শুরু করতে আপনার প্রথম সমিতি যোগ করুন।'
              : 'খোঁজার শর্ত বা দিন পরিবর্তন করে আবার চেষ্টা করুন।'
          }
          action={
            data.samities.length === 0 ? (
              <button type="button" onClick={openAdd} className={primaryBtnCls}>
                <Plus className="w-4 h-4" />
                <span>সমিতি যোগ করুন</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((s) => {
            const st = statsBySamity.get(s.id) ?? {members: 0, savings: 0, activeLoans: 0};
            return (
              <article
                key={s.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      {s.code} · {s.meetingDay} {s.meetingTime ? `(${toBnDigits(s.meetingTime)})` : ''}
                    </p>
                    <h3 className="text-base font-bold text-[#0c2340] mt-1 truncate">{s.name}</h3>
                    {s.village && <p className="text-xs text-slate-600 mt-0.5">{s.village}</p>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(s)}
                      aria-label="সমিতি সম্পাদনা"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-[#0c2340] cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(s)}
                      aria-label="সমিতি মুছুন"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 py-3 border-y border-slate-100 text-center">
                  <div>
                    <p className="text-xs text-slate-500">সদস্য</p>
                    <p className="text-sm font-bold text-[#0c2340] tabular-nums mt-0.5">
                      {toBnDigits(st.members)} জন
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">সঞ্চয়</p>
                    <p className="text-sm font-bold text-teal-700 tabular-nums mt-0.5">
                      {formatBDT(st.savings)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">চলমান ঋণ</p>
                    <p className="text-sm font-bold text-[#0c2340] tabular-nums mt-0.5">
                      {toBnDigits(st.activeLoans)}টি
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 truncate">
                    {s.leaderName ? `সভাপতি: ${s.leaderName}` : 'সভাপতির নাম নেই'}
                    {s.leaderPhone ? ` · ${toBnDigits(s.leaderPhone)}` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenMembersForSamity(s.id)}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#f0f5fc] hover:bg-[#e3ecf8] text-[#0c2340] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    <span>সদস্য তালিকা</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'সমিতি সম্পাদনা করুন' : 'নতুন সমিতি নিবন্ধন'}
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="samity-form"
              className={`flex-1 ${primaryBtnCls}`}
            >
              সংরক্ষণ করুন
            </button>
          </div>
        }
      >
        <form id="samity-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && <p className="text-xs text-rose-600 font-medium">{formError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="সমিতি কোড">
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({...form, code: e.target.value})}
                placeholder="SM-001"
                className={inputCls}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="সমিতির নাম" required>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({...form, name: e.target.value})}
                  placeholder="যেমন: শাপলা মহিলা সমিতি"
                  className={inputCls}
                />
              </Field>
            </div>
          </div>
          <Field label="গ্রাম / এলাকা">
            <input
              type="text"
              value={form.village}
              onChange={(e) => setForm({...form, village: e.target.value})}
              placeholder="গ্রামের নাম বা পাড়া"
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="সাপ্তাহিক সভার দিন">
              <select
                value={form.meetingDay}
                onChange={(e) => setForm({...form, meetingDay: e.target.value})}
                className={selectCls}
              >
                {MEETING_DAYS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </Field>
            <Field label="সভার সময়">
              <input
                type="time"
                value={form.meetingTime}
                onChange={(e) => setForm({...form, meetingTime: e.target.value})}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="সভাপতির নাম">
              <input
                type="text"
                value={form.leaderName}
                onChange={(e) => setForm({...form, leaderName: e.target.value})}
                placeholder="সভাপতি বা দলনেত্রী"
                className={inputCls}
              />
            </Field>
            <Field label="সভাপতির মোবাইল">
              <input
                type="tel"
                value={form.leaderPhone}
                onChange={(e) => setForm({...form, leaderPhone: e.target.value})}
                placeholder="01XXXXXXXXX"
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="মন্তব্য / নোট">
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({...form, notes: e.target.value})}
              placeholder="সভার স্থান বা অতিরিক্ত তথ্য"
              className={`${inputCls} min-h-[76px]`}
            />
          </Field>
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="সমিতি মুছে ফেলবেন?"
        message={`"${deleteTarget?.name ?? ''}" সমিতিটি মুছে ফেললে এটি আর তালিকা থেকে দেখা যাবে না। সদস্যদের রেকর্ড সুরক্ষিত থাকবে।`}
        confirmLabel="মুছে ফেলুন"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await onDeleteSamity(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
