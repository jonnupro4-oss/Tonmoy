export type Frequency = 'weekly' | 'biweekly' | 'monthly';
export type ProfitMethod = 'flat' | 'reducing';
export type MemberStatus = 'active' | 'inactive';
export type LoanStatus = 'active' | 'closed' | 'overdue';
export type InstallmentStatus = 'pending' | 'partial' | 'paid' | 'overdue';
export type SavingsType = 'deposit' | 'withdrawal';
export type TaskPriority = 'high' | 'medium' | 'low';
export type ReminderCategory = 'installment' | 'meeting' | 'savings' | 'task' | 'backup' | 'other';

export interface Samity {
  id: string;
  code: string;
  name: string;
  village: string;
  meetingDay: string; // e.g., 'শনিবার'
  meetingTime: string; // e.g., '09:30'
  leaderName: string;
  leaderPhone: string;
  notes: string;
  createdAt: string;
}

export interface Member {
  id: string;
  memberNo: string;
  name: string;
  guardianName: string;
  phone: string;
  nid: string;
  address: string;
  samityId: string;
  joinDate: string;
  status: MemberStatus;
  nomineeName: string;
  notes: string;
  createdAt: string;
}

export interface SavingsTransaction {
  id: string;
  memberId: string;
  samityId: string;
  type: SavingsType;
  amount: number;
  date: string;
  note: string;
  createdAt: string;
}

export interface Loan {
  id: string;
  loanNo: string;
  memberId: string;
  samityId: string;
  principal: number;
  profitRate: number; // annual % or flat % based on method
  method: ProfitMethod;
  frequency: Frequency;
  totalInstallments: number;
  profitAmount: number;
  totalPayable: number;
  installmentAmount: number;
  disburseDate: string;
  firstInstallmentDate: string;
  serviceCharge: number;
  purpose: string;
  status: LoanStatus;
  createdAt: string;
}

export interface Installment {
  id: string;
  loanId: string;
  memberId: string;
  samityId: string;
  number: number;
  dueDate: string;
  principalPart: number;
  profitPart: number;
  dueAmount: number;
  paidAmount: number;
  paidDate?: string;
  status: InstallmentStatus;
}

export interface Payment {
  id: string;
  receiptNo: string;
  memberId: string;
  samityId: string;
  loanId?: string;
  installmentId?: string;
  category: 'installment' | 'savings_deposit' | 'savings_withdrawal' | 'fee';
  amount: number;
  date: string;
  note: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  samityId?: string;
  memberId?: string;
  priority: TaskPriority;
  completed: boolean;
  notes: string;
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  category: ReminderCategory;
  note: string;
  completed: boolean;
  dismissed?: boolean;
  notifiedAt?: string;
  createdAt: string;
}

export interface AppSettings {
  autoLockMinutes: number; // 0 = never, 1, 2, 5, 10, 15, 30
  defaultProfitRate: number;
  defaultMethod: ProfitMethod;
  fieldOfficerName: string;
  branchName: string;
  lastBackupDate?: string;
  notificationsEnabled: boolean;
}

export interface SecurityMeta {
  salt: string; // base64
  iterations: number;
  verifyCt: string; // base64
  verifyIv: string; // base64
  pinLength: number;
  updatedAt: string;
}

export interface AppDataState {
  samities: Samity[];
  members: Member[];
  savings: SavingsTransaction[];
  loans: Loan[];
  installments: Installment[];
  payments: Payment[];
  tasks: TaskItem[];
  reminders: ReminderItem[];
}

export interface EncryptedEnvelope {
  id: string;
  iv: string; // base64
  ct: string; // base64
}

export interface EncryptedBackupFile {
  app: 'SEBA_FIELD_MANAGER_OFFLINE';
  formatVersion: 1;
  exportedAt: string;
  salt: string;
  iterations: number;
  iv: string;
  ct: string;
  counts: {
    samities: number;
    members: number;
    savings: number;
    loans: number;
    installments: number;
    payments: number;
    tasks: number;
    reminders: number;
  };
}

export type AppTab = 'dashboard' | 'samities' | 'loans' | 'schedule' | 'more';
export type SubSection =
  | 'members'
  | 'savings'
  | 'payments'
  | 'calculator'
  | 'reports'
  | 'backup'
  | 'security'
  | 'reminders'
  | 'tasks'
  | 'calendar'
  | 'install';
