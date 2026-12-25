import React, {useMemo, useState} from 'react';
import {Edit2, Phone, Plus, Search, Trash2, Users} from 'lucide-react';
import type {AppDataState, Member, MemberStatus} from '../types';
import {formatBDT, formatBnDate, generateId, loanStatusLabel, toBnDigits, todayISO} from '../lib/format';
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

interface MembersViewProps {
  data: AppDataState;
  initialSamityFilter?: string;
  onBack?: () => void;
  onSaveMember: (member: Member) => Promise<void>;
  onDeleteMember: (id: string) => Promise<void>;
}

const emptyMember = (samityId = ''): Omit<Member, 'id' | 'createdAt'> => ({
  memberNo: '',
  name: '',
  guardianName: '',
  phone: '',
  nid: '',
  address: '',
  samityId,
  joinDate: todayISO(),
  status: 'active',
  nomineeName: '',
  notes: '',
});

export const MembersView: React.FC<MembersViewProps> = ({
  data,
  initialSamityFilter = 'all',
  onBack,
  onSaveMember,
  onDeleteMember,
}) => {
  const [search, setSearch] = useState('');
  const [samityFilter, setSamityFilter] = useState(initialSamityFilter);
  const [statusFilter, setStatusFilter] = useState<'all' | MemberStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [form, setForm] = useState(emptyMember());
  const [formError, setFormError] = useState('');
  const [detailMember, setDetailMember] = useState<Member | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);

  const samityMap = useMemo(() => new Map(data.samities.map((s) => [s.id, s])), [data.samities]);

  const savingsByMember = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of data.savings) {
      const prev = map.get(t.memberId) ?? 0;
      map.set(t.memberId, prev + (t.type === 'deposit' ? t.amount : -t.amount));
    }
    return map;
  }, [data.savings]);

  const loanDueByMember = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of data.installments) {
      if (i.status === 'paid') continue;
      map.set(i.memberId, (map.get(i.memberId) ?? 0) + Math.max(0, i.dueAmount - i.paidAmount));
    }
    return map;
  }, [data.installments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.members
      .filter((m) => {
        if (samityFilter !== 'all' && m.samityId !== samityFilter) return false;
        if (statusFilter !== 'all' && m.status !== statusFilter) return false;
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.memberNo.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q) ||
          m.nid.toLowerCase().includes(q) ||
          m.guardianName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data.members, search, samityFilter, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    const nextNo = `MB-${String(data.members.length + 1).padStart(4, '0')}`;
    const defaultSamity =
      samityFilter !== 'all' ? samityFilter : (data.samities[0]?.id ?? '');
    setForm({...emptyMember(defaultSamity), memberNo: nextNo});
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (m: Member) => {
    setEditing(m);
    setForm({
      memberNo: m.memberNo,
      name: m.name,
      guardianName: m.guardianName,
      phone: m.phone,
      nid: m.nid,
      address: m.address,
      samityId: m.samityId,
      joinDate: m.joinDate,
      status: m.status,
      nomineeName: m.nomineeName,
      notes: m.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('সদস্যের নাম আবশ্যক।');
      return;
    }
    const member: Member = {
      id: editing?.id ?? generateId('mem'),
      memberNo: form.memberNo.trim() || `MB-${String(data.members.length + 1).padStart(4, '0')}`,
      name: form.name.trim(),
      guardianName: form.guardianName.trim(),
      phone: form.phone.trim(),
      nid: form.nid.trim(),
      address: form.address.trim(),
      samityId: form.samityId,
      joinDate: form.joinDate || todayISO(),
      status: form.status,
      nomineeName: form.nomineeName.trim(),
      notes: form.notes.trim(),
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    };
    await onSaveMember(member);
    setModalOpen(false);
    if (detailMember?.id === member.id) setDetailMember(member);
  };

  const memberLoans = useMemo(
    () => (detailMember ? data.loans.filter((l) => l.memberId === detailMember.id) : []),
    [data.loans, detailMember],
  );
  const memberPayments = useMemo(
    () =>
      detailMember
        ? data.payments
            .filter((p) => p.memberId === detailMember.id)
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 10)
        : [],
    [data.payments, detailMember],
  );

  return (
    <div className="space-y-4">
      <SectionHeader
        title="সদস্য নিবন্ধন"
        subtitle={`মোট ${toBnDigits(data.members.length)} জন সদস্য`}
        onBack={onBack}
        action={
          <button type="button" onClick={openAdd} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            <span>নতুন সদস্য</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative sm:col-span-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, মোবাইল বা এনআইডি..."
            className={`${inputCls} pl-10`}
          />
        </div>
        <select
          value={samityFilter}
          onChange={(e) => setSamityFilter(e.target.value)}
          className={selectCls}
          aria-label="সমিতি অনুযায়ী ফিল্টার"
        >
          <option value="all">সকল সমিতি</option>
          {data.samities.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | MemberStatus)}
          className={selectCls}
          aria-label="অবস্থা অনুযায়ী ফিল্টার"
        >
          <option value="all">সকল অবস্থা</option>
          <option value="active">সক্রিয়</option>
          <option value="inactive">নিষ্ক্রিয়</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="কোনো সদস্য পাওয়া যায়নি"
          description={
            data.members.length === 0
              ? 'নতুন সদস্য নিবন্ধন করে সঞ্চয় ও ঋণ ব্যবস্থাপনা শুরু করুন।'
              : 'খোঁজার শব্দ বা ফিল্টার পরিবর্তন করে চেষ্টা করুন।'
          }
          action={
            data.members.length === 0 ? (
              <button type="button" onClick={openAdd} className={primaryBtnCls}>
                <Plus className="w-4 h-4" />
                <span>সদস্য যোগ করুন</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
          {filtered.map((m) => {
            const samity = samityMap.get(m.samityId);
            const savings = savingsByMember.get(m.id) ?? 0;
            const loanDue = loanDueByMember.get(m.id) ?? 0;
            return (
              <div
                key={m.id}
                onClick={() => setDetailMember(m)}
                className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#0c2340] truncate">{m.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {m.memberNo} · {samity?.name ?? 'সমিতি নেই'}
                    {m.phone ? ` · ${toBnDigits(m.phone)}` : ''}
                    {m.status === 'inactive' ? ' · নিষ্ক্রিয়' : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-teal-700 tabular-nums">{formatBDT(savings)}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {loanDue > 0 ? `বকেয়া ${formatBDT(loanDue)}` : 'ঋণ নেই'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Member Detail Sheet */}
      <ModalSheet
        open={Boolean(detailMember)}
        onClose={() => setDetailMember(null)}
        title={detailMember?.name ?? 'সদস্যের বিবরণ'}
        footer={
          detailMember && (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(detailMember);
                }}
                className="min-h-[46px] px-4 rounded-xl border border-rose-200 text-rose-600 text-sm font-semibold hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>মুছুন</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailMember;
                  setDetailMember(null);
                  openEdit(target);
                }}
                className={`flex-1 ${primaryBtnCls}`}
              >
                <Edit2 className="w-4 h-4" />
                <span>তথ্য সম্পাদনা</span>
              </button>
            </div>
          )
        }
      >
        {detailMember && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 bg-[#f0f5fc] rounded-xl p-4">
              <div>
                <p className="text-xs text-slate-600">মোট সঞ্চয়</p>
                <p className="text-lg font-bold text-teal-700 tabular-nums mt-0.5">
                  {formatBDT(savingsByMember.get(detailMember.id) ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-600">মোট ঋণ বকেয়া</p>
                <p className="text-lg font-bold text-[#0c2340] tabular-nums mt-0.5">
                  {formatBDT(loanDueByMember.get(detailMember.id) ?? 0)}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 text-sm">
              {[
                ['সদস্য নং', detailMember.memberNo],
                ['সমিতি', samityMap.get(detailMember.samityId)?.name ?? '—'],
                ['অভিভাবক/পিতা/স্বামী', detailMember.guardianName || '—'],
                ['মোবাইল', detailMember.phone ? toBnDigits(detailMember.phone) : '—'],
                ['এনআইডি', detailMember.nid ? toBnDigits(detailMember.nid) : '—'],
                ['নমিনি', detailMember.nomineeName || '—'],
                ['যোগদানের তারিখ', formatBnDate(detailMember.joinDate)],
                ['অবস্থা', detailMember.status === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়'],
                ['ঠিকানা', detailMember.address || '—'],
              ].map(([k, v]) => (
                <div key={k} className="py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">{k}</span>
                  <span className="text-[#0c2340] font-medium text-right">{v}</span>
                </div>
              ))}
            </div>

            {detailMember.phone && (
              <a
                href={`tel:${detailMember.phone}`}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 flex items-center justify-center gap-2 text-sm font-semibold text-[#0c2340] hover:bg-slate-50"
              >
                <Phone className="w-4 h-4 text-teal-600" />
                <span>কল করুন ({toBnDigits(detailMember.phone)})</span>
              </a>
            )}

            <div>
              <h4 className="text-sm font-bold text-[#0c2340] mb-2">ঋণের তালিকা ({toBnDigits(memberLoans.length)})</h4>
              {memberLoans.length === 0 ? (
                <p className="text-xs text-slate-500">কোনো ঋণের রেকর্ড নেই।</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                  {memberLoans.map((l) => (
                    <div key={l.id} className="p-3 flex justify-between text-xs">
                      <div>
                        <p className="font-semibold text-[#0c2340]">{l.loanNo} · {loanStatusLabel(l.status)}</p>
                        <p className="text-slate-500">{formatBnDate(l.disburseDate)}</p>
                      </div>
                      <p className="font-bold text-[#0c2340] tabular-nums">{formatBDT(l.totalPayable)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {memberPayments.length > 0 && (
              <div>
                <h4 className="text-sm font-bold text-[#0c2340] mb-2">সাম্প্রতিক লেনদেন</h4>
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                  {memberPayments.map((p) => (
                    <div key={p.id} className="p-3 flex justify-between text-xs">
                      <div>
                        <p className="font-medium text-[#0c2340]">
                          {p.category === 'installment'
                            ? 'কিস্তি আদায়'
                            : p.category === 'savings_deposit'
                              ? 'সঞ্চয় জমা'
                              : 'সঞ্চয় উত্তোলন'}
                        </p>
                        <p className="text-slate-500">{formatBnDate(p.date)} · {p.receiptNo}</p>
                      </div>
                      <p className="font-bold text-teal-700 tabular-nums">{formatBDT(p.amount)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </ModalSheet>

      {/* Add/Edit Modal */}
      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'সদস্যের তথ্য সম্পাদনা' : 'নতুন সদস্য নিবন্ধন'}
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold cursor-pointer"
            >
              বাতিল
            </button>
            <button type="submit" form="member-form" className={`flex-1 ${primaryBtnCls}`}>
              সংরক্ষণ করুন
            </button>
          </div>
        }
      >
        <form id="member-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && <p className="text-xs text-rose-600 font-medium">{formError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="সদস্য নং">
              <input
                type="text"
                value={form.memberNo}
                onChange={(e) => setForm({...form, memberNo: e.target.value})}
                className={inputCls}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="সদস্যের পূর্ণ নাম" required>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({...form, name: e.target.value})}
                  placeholder="যেমন: মোছাঃ রহিমা খাতুন"
                  className={inputCls}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="সমিতি নির্বাচন">
              <select
                value={form.samityId}
                onChange={(e) => setForm({...form, samityId: e.target.value})}
                className={selectCls}
              >
                <option value="">সমিতি নেই / ব্যক্তিগত</option>
                {data.samities.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </Field>
            <Field label="অবস্থা">
              <select
                value={form.status}
                onChange={(e) => setForm({...form, status: e.target.value as MemberStatus})}
                className={selectCls}
              >
                <option value="active">সক্রিয়</option>
                <option value="inactive">নিষ্ক্রিয়</option>
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="পিতা / স্বামীর নাম">
              <input
                type="text"
                value={form.guardianName}
                onChange={(e) => setForm({...form, guardianName: e.target.value})}
                className={inputCls}
              />
            </Field>
            <Field label="মোবাইল নম্বর">
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({...form, phone: e.target.value})}
                placeholder="01XXXXXXXXX"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="জাতীয় পরিচয়পত্র (NID)">
              <input
                type="text"
                value={form.nid}
                onChange={(e) => setForm({...form, nid: e.target.value})}
                className={inputCls}
              />
            </Field>
            <Field label="যোগদানের তারিখ">
              <input
                type="date"
                value={form.joinDate}
                onChange={(e) => setForm({...form, joinDate: e.target.value})}
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="নমিনির নাম">
            <input
              type="text"
              value={form.nomineeName}
              onChange={(e) => setForm({...form, nomineeName: e.target.value})}
              className={inputCls}
            />
          </Field>

          <Field label="ঠিকানা">
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({...form, address: e.target.value})}
              placeholder="গ্রাম, ডাকঘর, উপজেলা"
              className={inputCls}
            />
          </Field>

          <Field label="নোট">
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({...form, notes: e.target.value})}
              className={`${inputCls} min-h-[72px]`}
            />
          </Field>
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="সদস্য মুছে ফেলবেন?"
        message={`"${deleteTarget?.name ?? ''}"-এর সদস্য প্রোফাইল স্থায়ীভাবে মুছে ফেলা হবে।`}
        confirmLabel="মুছে ফেলুন"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteMember(deleteTarget.id);
            if (detailMember?.id === deleteTarget.id) setDetailMember(null);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
