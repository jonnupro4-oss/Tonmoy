import React, {useMemo, useState} from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Info,
  ListTodo,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  AppDataState,
  AppSettings,
  ReminderCategory,
  ReminderItem,
  TaskItem,
  TaskPriority,
} from '../types';
import {
  currentTimeHHMM,
  formatBDT,
  formatBnDate,
  formatBnMonthYear,
  formatBnWeekday,
  generateId,
  priorityLabel,
  reminderCategoryLabel,
  toBnDigits,
  todayISO,
} from '../lib/format';
import {
  EmptyState,
  Field,
  inputCls,
  ModalSheet,
  primaryBtnCls,
  SectionHeader,
  selectCls,
} from './UI';

interface ScheduleViewProps {
  data: AppDataState;
  settings: AppSettings;
  initialTab?: 'tasks' | 'calendar' | 'reminders';
  onBack?: () => void;
  onSaveTask: (task: TaskItem) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onSaveReminder: (rem: ReminderItem) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

const WEEKDAY_SHORT = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  data,
  settings,
  initialTab = 'tasks',
  onBack,
  onSaveTask,
  onDeleteTask,
  onSaveReminder,
  onDeleteReminder,
  onUpdateSettings,
}) => {
  const [subTab, setSubTab] = useState<'tasks' | 'calendar' | 'reminders'>(initialTab);
  const [taskModal, setTaskModal] = useState(false);
  const [remModal, setRemModal] = useState(false);
  const [taskFilter, setTaskFilter] = useState<'pending' | 'completed' | 'all'>('pending');

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDate, setTaskDate] = useState(todayISO());
  const [taskTime, setTaskTime] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskSamityId, setTaskSamityId] = useState('');
  const [taskNotes, setTaskNotes] = useState('');

  // Reminder form
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState(todayISO());
  const [remTime, setRemTime] = useState(currentTimeHHMM());
  const [remCat, setRemCat] = useState<ReminderCategory>('installment');
  const [remNote, setRemNote] = useState('');
  const [notifMsg, setNotifMsg] = useState('');

  // Calendar state
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState(todayISO());

  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);
  const samityMap = useMemo(() => new Map(data.samities.map((s) => [s.id, s])), [data.samities]);

  const calendarDays = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const startWeekday = first.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{iso: string; day: number} | null> = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({iso, day: d});
    }
    return cells;
  }, [calYear, calMonth]);

  const eventCountByDate = useMemo(() => {
    const map = new Map<string, number>();
    const bump = (d: string) => map.set(d, (map.get(d) ?? 0) + 1);
    for (const t of data.tasks) if (!t.completed) bump(t.date);
    for (const r of data.reminders) if (!r.completed) bump(r.date);
    for (const i of data.installments) if (i.status !== 'paid') bump(i.dueDate);
    return map;
  }, [data.tasks, data.reminders, data.installments]);

  const selectedDayDetails = useMemo(() => {
    const weekday = formatBnWeekday(selectedDay);
    return {
      meetings: data.samities.filter((s) => s.meetingDay === weekday),
      installments: data.installments.filter((i) => i.dueDate === selectedDay && i.status !== 'paid'),
      tasks: data.tasks.filter((t) => t.date === selectedDay),
      reminders: data.reminders.filter((r) => r.date === selectedDay),
    };
  }, [selectedDay, data]);

  const filteredTasks = useMemo(() => {
    return data.tasks
      .filter((t) => {
        if (taskFilter === 'pending') return !t.completed;
        if (taskFilter === 'completed') return t.completed;
        return true;
      })
      .sort((a, b) => Number(a.completed) - Number(b.completed) || a.date.localeCompare(b.date));
  }, [data.tasks, taskFilter]);

  const sortedReminders = useMemo(
    () =>
      [...data.reminders].sort(
        (a, b) =>
          Number(a.completed) - Number(b.completed) ||
          `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`),
      ),
    [data.reminders],
  );

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await onSaveTask({
      id: generateId('task'),
      title: taskTitle.trim(),
      date: taskDate || todayISO(),
      time: taskTime || undefined,
      samityId: taskSamityId || undefined,
      priority: taskPriority,
      completed: false,
      notes: taskNotes.trim(),
      createdAt: new Date().toISOString(),
    });
    setTaskTitle('');
    setTaskNotes('');
    setTaskTime('');
    setTaskModal(false);
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    await onSaveReminder({
      id: generateId('rem'),
      title: remTitle.trim(),
      date: remDate || todayISO(),
      time: remTime || '09:00',
      category: remCat,
      note: remNote.trim(),
      completed: false,
      createdAt: new Date().toISOString(),
    });
    setRemTitle('');
    setRemNote('');
    setRemModal(false);
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      setNotifMsg('এই ব্রাউজারটি নোটিফিকেশন সমর্থন করে না। ইন-অ্যাপ রিমাইন্ডার সক্রিয় থাকবে।');
      return;
    }
    if (settings.notificationsEnabled && Notification.permission === 'granted') {
      await onUpdateSettings({notificationsEnabled: false});
      setNotifMsg('ব্রাউজার নোটিফিকেশন বন্ধ করা হয়েছে।');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      await onUpdateSettings({notificationsEnabled: true});
      setNotifMsg('অনুমতি পাওয়া গেছে। অ্যাপ খোলা থাকা অবস্থায় নির্ধারিত সময়ে নোটিফিকেশন দেখানো হবে।');
    } else {
      await onUpdateSettings({notificationsEnabled: false});
      setNotifMsg('নোটিফিকেশন অনুমতি দেওয়া হয়নি। তবে ইন-অ্যাপ রিমাইন্ডার সর্বদা কাজ করবে।');
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="কাজ, ক্যালেন্ডার ও রিমাইন্ডার"
        subtitle="দৈনন্দিন মাঠপর্যায়ের পরিকল্পনা ও স্মারক"
        onBack={onBack}
        action={
          subTab === 'tasks' ? (
            <button type="button" onClick={() => setTaskModal(true)} className={primaryBtnCls}>
              <Plus className="w-4 h-4" />
              <span>নতুন কাজ</span>
            </button>
          ) : subTab === 'reminders' ? (
            <button type="button" onClick={() => setRemModal(true)} className={primaryBtnCls}>
              <Plus className="w-4 h-4" />
              <span>রিমাইন্ডার</span>
            </button>
          ) : undefined
        }
      />

      {/* Segmented switcher */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-xl">
        {[
          {id: 'tasks', label: 'কাজ', icon: ListTodo},
          {id: 'calendar', label: 'ক্যালেন্ডার', icon: Calendar},
          {id: 'reminders', label: 'রিমাইন্ডার', icon: Bell},
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id as 'tasks' | 'calendar' | 'reminders')}
              className={`min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                active ? 'bg-white text-[#0c2340] shadow-xs' : 'text-slate-600'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TASKS */}
      {subTab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            {([
              ['pending', 'অসমাপ্ত'],
              ['completed', 'সম্পন্ন'],
              ['all', 'সকল'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTaskFilter(key)}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  taskFilter === key
                    ? 'bg-[#0c2340] text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={<ListTodo className="w-6 h-6" />}
              title="কোনো কাজ তালিকাভুক্ত নেই"
              description="সমিতি সভা, কিস্তি আদায় বা ফলোআপের জন্য নতুন দৈনিক কাজ যোগ করুন।"
              action={
                <button type="button" onClick={() => setTaskModal(true)} className={primaryBtnCls}>
                  <Plus className="w-4 h-4" />
                  <span>কাজ যোগ করুন</span>
                </button>
              }
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
              {filteredTasks.map((t) => (
                <div key={t.id} className="px-4 py-3.5 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onSaveTask({...t, completed: !t.completed})}
                    aria-label={t.completed ? 'অসমাপ্ত করুন' : 'সম্পন্ন করুন'}
                    className="min-h-[44px] min-w-[44px] -ml-2 -my-1 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {t.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-teal-600" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1 pt-1">
                    <p
                      className={`text-sm font-semibold ${
                        t.completed ? 'line-through text-slate-400' : 'text-[#0c2340]'
                      }`}
                    >
                      {t.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatBnDate(t.date)}
                      {t.time ? ` · ${toBnDigits(t.time)}` : ''}
                      {` · ${priorityLabel(t.priority)}`}
                      {t.samityId ? ` · ${samityMap.get(t.samityId)?.name ?? ''}` : ''}
                    </p>
                    {t.notes && <p className="text-xs text-slate-400 mt-1">{t.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(t.id)}
                    aria-label="কাজ মুছুন"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CALENDAR */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5">
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                aria-label="আগের মাস"
                onClick={() => {
                  if (calMonth === 0) {
                    setCalMonth(11);
                    setCalYear((y) => y - 1);
                  } else {
                    setCalMonth((m) => m - 1);
                  }
                }}
                className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 flex items-center justify-center text-[#0c2340] cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h3 className="text-base font-bold text-[#0c2340]">
                {formatBnMonthYear(calYear, calMonth)}
              </h3>
              <button
                type="button"
                aria-label="পরের মাস"
                onClick={() => {
                  if (calMonth === 11) {
                    setCalMonth(0);
                    setCalYear((y) => y + 1);
                  } else {
                    setCalMonth((m) => m + 1);
                  }
                }}
                className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 flex items-center justify-center text-[#0c2340] cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 mb-2">
              {WEEKDAY_SHORT.map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} />;
                const isSelected = cell.iso === selectedDay;
                const isToday = cell.iso === todayISO();
                const count = eventCountByDate.get(cell.iso) ?? 0;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDay(cell.iso)}
                    className={`min-h-[46px] rounded-xl flex flex-col items-center justify-center text-sm font-medium tabular-nums transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0c2340] text-white'
                        : isToday
                          ? 'bg-teal-50 text-teal-800 font-bold border border-teal-200'
                          : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{toBnDigits(cell.day)}</span>
                    {count > 0 && (
                      <span
                        className={`text-[10px] leading-none mt-0.5 ${
                          isSelected ? 'text-teal-300' : 'text-teal-700'
                        }`}
                      >
                        {toBnDigits(count)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#0c2340]">
                {formatBnDate(selectedDay)}
              </h3>
              <p className="text-xs text-slate-500">{formatBnWeekday(selectedDay)}</p>
            </div>

            {selectedDayDetails.meetings.length === 0 &&
            selectedDayDetails.installments.length === 0 &&
            selectedDayDetails.tasks.length === 0 &&
            selectedDayDetails.reminders.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">এই দিনে কোনো নির্ধারিত কর্মসূচি নেই।</p>
            ) : (
              <div className="space-y-4 text-sm">
                {selectedDayDetails.meetings.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-1.5">সমিতি সভা</p>
                    <ul className="space-y-1.5">
                      {selectedDayDetails.meetings.map((s) => (
                        <li key={s.id} className="p-3 rounded-xl bg-[#f0f5fc] text-[#0c2340] text-xs font-medium">
                          {s.name} · {toBnDigits(s.meetingTime || '09:30')}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {selectedDayDetails.installments.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-1.5">
                      প্রাপ্য কিস্তি ({toBnDigits(selectedDayDetails.installments.length)}টি)
                    </p>
                    <ul className="space-y-1.5">
                      {selectedDayDetails.installments.map((inst) => (
                        <li key={inst.id} className="p-3 rounded-xl bg-teal-50 flex justify-between text-xs">
                          <span className="font-medium text-[#0c2340]">
                            {memberMap.get(inst.memberId)?.name ?? 'সদস্য'} (কিস্তি {toBnDigits(inst.number)})
                          </span>
                          <span className="font-bold text-teal-700 tabular-nums">
                            {formatBDT(inst.dueAmount - inst.paidAmount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {selectedDayDetails.tasks.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-1.5">দৈনিক কাজ</p>
                    <ul className="space-y-1.5">
                      {selectedDayDetails.tasks.map((t) => (
                        <li key={t.id} className="p-3 rounded-xl border border-slate-100 text-xs text-slate-700">
                          {t.completed ? '✓ ' : ''}{t.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {selectedDayDetails.reminders.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-1.5">রিমাইন্ডার</p>
                    <ul className="space-y-1.5">
                      {selectedDayDetails.reminders.map((r) => (
                        <li key={r.id} className="p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900">
                          {r.title} · {toBnDigits(r.time)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* REMINDERS */}
      {subTab === 'reminders' && (
        <div className="space-y-4">
          <div className="bg-[#f0f5fc] border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-[#0c2340] shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700 leading-relaxed space-y-1">
                <p className="font-semibold text-[#0c2340]">অফলাইন রিমাইন্ডার সম্পর্কে গুরুত্বপূর্ণ তথ্য</p>
                <p>
                  অ্যাপ খোলা থাকাকালীন সকল ইন-অ্যাপ রিমাইন্ডার নির্ভরযোগ্যভাবে দেখানো হয়। ব্রাউজার নোটিফিকেশন চালু করলে অনুমতি সাপেক্ষে অফলাইনেও সতর্কবার্তা দেখানো হতে পারে। তবে অ্যাপ বা ব্রাউজার সম্পূর্ণ বন্ধ থাকলে অ্যান্ড্রয়েডে নির্ভরযোগ্য ব্যাকগ্রাউন্ড নোটিফিকেশন পাওয়ার জন্য আলাদা নেটিভ অ্যান্ড্রয়েড অ্যাপ (Android-specific implementation) প্রয়োজন হতে পারে—তাই ব্রাউজার নোটিফিকেশন নিশ্চিত (guaranteed) নয়।
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/80">
              <span className="text-xs font-medium text-[#0c2340]">
                ব্রাউজার নোটিফিকেশন: {settings.notificationsEnabled ? 'চালু' : 'বন্ধ'}
              </span>
              <button
                type="button"
                onClick={handleRequestNotifications}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0c2340] text-white text-xs font-semibold cursor-pointer"
              >
                {settings.notificationsEnabled ? 'বন্ধ করুন' : 'অনুমতি দিন'}
              </button>
            </div>
            {notifMsg && <p className="text-xs text-teal-700 font-medium">{notifMsg}</p>}
          </div>

          {sortedReminders.length === 0 ? (
            <EmptyState
              icon={<Bell className="w-6 h-6" />}
              title="কোনো রিমাইন্ডার সেট করা নেই"
              description="কিস্তি আদায়, সমিতি সভা বা নিয়মিত ব্যাকআপের কথা মনে করিয়ে দিতে রিমাইন্ডার যোগ করুন।"
              action={
                <button type="button" onClick={() => setRemModal(true)} className={primaryBtnCls}>
                  <Plus className="w-4 h-4" />
                  <span>রিমাইন্ডার যোগ করুন</span>
                </button>
              }
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
              {sortedReminders.map((r) => (
                <div key={r.id} className="px-4 py-3.5 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onSaveReminder({...r, completed: !r.completed})}
                    className="min-h-[44px] min-w-[44px] -ml-2 -my-1 flex items-center justify-center cursor-pointer"
                    aria-label="রিমাইন্ডার সম্পন্ন"
                  >
                    {r.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-teal-600" />
                    ) : (
                      <Bell className="w-5 h-5 text-amber-600" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1 pt-1">
                    <p className={`text-sm font-semibold ${r.completed ? 'line-through text-slate-400' : 'text-[#0c2340]'}`}>
                      {r.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatBnDate(r.date)} · {toBnDigits(r.time)} · {reminderCategoryLabel(r.category)}
                    </p>
                    {r.note && <p className="text-xs text-slate-400 mt-0.5">{r.note}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteReminder(r.id)}
                    aria-label="রিমাইন্ডার মুছুন"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* New Task Modal */}
      <ModalSheet
        open={taskModal}
        onClose={() => setTaskModal(false)}
        title="নতুন দৈনিক কাজ"
        footer={
          <button type="submit" form="task-form" className={`w-full ${primaryBtnCls}`}>
            কাজ সংরক্ষণ করুন
          </button>
        }
      >
        <form id="task-form" onSubmit={handleAddTask} className="space-y-4">
          <Field label="কাজের বিবরণ" required>
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="যেমন: শাপলা সমিতির সাপ্তাহিক কিস্তি সংগ্রহ"
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="তারিখ">
              <input
                type="date"
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="সময় (ঐচ্ছিক)">
              <input
                type="time"
                value={taskTime}
                onChange={(e) => setTaskTime(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="অগ্রাধিকার">
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                className={selectCls}
              >
                <option value="high">জরুরি</option>
                <option value="medium">মাঝারি</option>
                <option value="low">সাধারণ</option>
              </select>
            </Field>
            <Field label="সমিতি (ঐচ্ছিক)">
              <select
                value={taskSamityId}
                onChange={(e) => setTaskSamityId(e.target.value)}
                className={selectCls}
              >
                <option value="">নির্বাচন করুন</option>
                {data.samities.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="নোট">
            <textarea
              rows={2}
              value={taskNotes}
              onChange={(e) => setTaskNotes(e.target.value)}
              className={`${inputCls} min-h-[72px]`}
            />
          </Field>
        </form>
      </ModalSheet>

      {/* New Reminder Modal */}
      <ModalSheet
        open={remModal}
        onClose={() => setRemModal(false)}
        title="নতুন রিমাইন্ডার"
        footer={
          <button type="submit" form="rem-form" className={`w-full ${primaryBtnCls}`}>
            রিমাইন্ডার সেট করুন
          </button>
        }
      >
        <form id="rem-form" onSubmit={handleAddReminder} className="space-y-4">
          <Field label="রিমাইন্ডারের শিরোনাম" required>
            <input
              type="text"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="যেমন: রহিমা খাতুনের কিস্তি ফলোআপ"
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="তারিখ">
              <input
                type="date"
                value={remDate}
                onChange={(e) => setRemDate(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="সময়">
              <input
                type="time"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="ধরন">
            <select
              value={remCat}
              onChange={(e) => setRemCat(e.target.value as ReminderCategory)}
              className={selectCls}
            >
              <option value="installment">কিস্তি</option>
              <option value="meeting">সমিতি সভা</option>
              <option value="savings">সঞ্চয়</option>
              <option value="task">কাজ</option>
              <option value="backup">ব্যাকআপ</option>
              <option value="other">অন্যান্য</option>
            </select>
          </Field>
          <Field label="নোট">
            <input
              type="text"
              value={remNote}
              onChange={(e) => setRemNote(e.target.value)}
              className={inputCls}
            />
          </Field>
        </form>
      </ModalSheet>
    </div>
  );
};
