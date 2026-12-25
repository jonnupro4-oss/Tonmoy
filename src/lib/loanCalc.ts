import type {Frequency, Installment, ProfitMethod} from '../types';
import {generateId, parseLocalDate} from './format';

export interface LoanScheduleRow {
  number: number;
  dueDate: string;
  principalPart: number;
  profitPart: number;
  dueAmount: number;
  remainingBalance: number;
}

export interface LoanCalculationResult {
  principal: number;
  profitRate: number;
  method: ProfitMethod;
  frequency: Frequency;
  totalInstallments: number;
  profitAmount: number;
  totalPayable: number;
  installmentAmount: number;
  durationMonths: number;
  schedule: LoanScheduleRow[];
}

function addInterval(baseDate: Date, index: number, frequency: Frequency): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  if (frequency === 'weekly') {
    d.setDate(d.getDate() + index * 7);
  } else if (frequency === 'biweekly') {
    d.setDate(d.getDate() + index * 14);
  } else {
    d.setMonth(d.getMonth() + index);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function periodsPerYear(frequency: Frequency): number {
  if (frequency === 'weekly') return 52;
  if (frequency === 'biweekly') return 26;
  return 12;
}

export function calculateLoan(params: {
  principal: number;
  profitRate: number;
  method: ProfitMethod;
  frequency: Frequency;
  totalInstallments: number;
  firstInstallmentDate: string;
}): LoanCalculationResult {
  const principal = Math.max(0, Number(params.principal) || 0);
  const profitRate = Math.max(0, Number(params.profitRate) || 0);
  const n = Math.max(1, Math.round(Number(params.totalInstallments) || 1));
  const freq = params.frequency;
  const ppy = periodsPerYear(freq);
  const durationYears = n / ppy;
  const durationMonths = Math.round(durationYears * 12 * 10) / 10;
  const baseDate = parseLocalDate(params.firstInstallmentDate) ?? new Date();

  const schedule: LoanScheduleRow[] = [];
  let totalProfit = 0;
  let totalPayable = 0;
  let baseInstallment = 0;

  if (params.method === 'flat') {
    // SEBA flat-rate calculation: profit = principal * (rate/100) * durationYears
    // For short microfinance cycles (<1 year), user can also treat rate as annual; standard SEBA formula
    totalProfit = Math.round(principal * (profitRate / 100) * (n >= ppy ? durationYears : 1));
    if (n < ppy) {
      // Scale proportionally when rate is annual for cycles shorter than 1 year
      totalProfit = Math.round(principal * (profitRate / 100) * durationYears);
    }
    totalPayable = principal + totalProfit;
    baseInstallment = Math.ceil(totalPayable / n);
    const basePrincipalPart = Math.floor(principal / n);
    const baseProfitPart = Math.floor(totalProfit / n);

    let remainingPrincipal = principal;
    let remainingProfit = totalProfit;
    let remainingBalance = totalPayable;

    for (let i = 0; i < n; i++) {
      const isLast = i === n - 1;
      const pPart = isLast ? remainingPrincipal : basePrincipalPart;
      const prPart = isLast ? remainingProfit : baseProfitPart;
      const due = pPart + prPart;
      remainingPrincipal -= pPart;
      remainingProfit -= prPart;
      remainingBalance = Math.max(0, remainingBalance - due);

      schedule.push({
        number: i + 1,
        dueDate: addInterval(baseDate, i, freq),
        principalPart: pPart,
        profitPart: prPart,
        dueAmount: due,
        remainingBalance,
      });
    }
    if (schedule.length > 0) {
      baseInstallment = schedule[0].dueAmount;
    }
  } else {
    // Reducing balance EMI formula
    const periodRate = profitRate / 100 / ppy;
    if (periodRate === 0) {
      baseInstallment = Math.ceil(principal / n);
    } else {
      const pow = Math.pow(1 + periodRate, n);
      baseInstallment = Math.round((principal * periodRate * pow) / (pow - 1));
    }

    let remainingPrincipal = principal;
    let accProfit = 0;

    for (let i = 0; i < n; i++) {
      const isLast = i === n - 1;
      const prPart = Math.round(remainingPrincipal * periodRate);
      let pPart = isLast ? remainingPrincipal : Math.min(remainingPrincipal, Math.max(0, baseInstallment - prPart));
      const due = pPart + prPart;
      remainingPrincipal = Math.max(0, remainingPrincipal - pPart);
      accProfit += prPart;

      schedule.push({
        number: i + 1,
        dueDate: addInterval(baseDate, i, freq),
        principalPart: pPart,
        profitPart: prPart,
        dueAmount: due,
        remainingBalance: remainingPrincipal,
      });
    }
    totalProfit = accProfit;
    totalPayable = principal + totalProfit;
  }

  return {
    principal,
    profitRate,
    method: params.method,
    frequency: freq,
    totalInstallments: n,
    profitAmount: totalProfit,
    totalPayable,
    installmentAmount: baseInstallment,
    durationMonths,
    schedule,
  };
}

export function buildInstallmentsFromSchedule(
  schedule: LoanScheduleRow[],
  loanId: string,
  memberId: string,
  samityId: string,
): Installment[] {
  return schedule.map((row) => ({
    id: generateId('inst'),
    loanId,
    memberId,
    samityId,
    number: row.number,
    dueDate: row.dueDate,
    principalPart: row.principalPart,
    profitPart: row.profitPart,
    dueAmount: row.dueAmount,
    paidAmount: 0,
    status: 'pending',
  }));
}
