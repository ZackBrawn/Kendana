import * as FinLogos from '../finlogos';
import { IconMap, PhosphorIconMap } from './icons';

export const resolveIcon = (iconName) => {
  if (!iconName || typeof iconName !== 'string') return null;
  const name = iconName.trim();
  if (FinLogos[name]) return FinLogos[name];
  if (PhosphorIconMap[name]) return PhosphorIconMap[name];
  if (IconMap[name]) return IconMap[name];
  // Nama Lucide dari data lama/ekspor sering memakai kebab-case (mis. "shopping-cart").
  const pascal = name.split(/[-_\s]+/).filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');
  return IconMap[pascal] || null;
};

export const formatRp = (val) => {
  const num = Number(val || 0);
  const formatted = Math.abs(num).toLocaleString('id-ID');
  return (num < 0 ? '-' : '') + 'Rp ' + formatted;
};

export const formatCustomLabel = (dateStr) => {
  if (!dateStr) return 'Pilih';
  const parts = dateStr.split('-');
  return `${parts[2]}/${parts[1]}/${parts[0]}`; // DD/MM/YYYY
};

export const formatGroupDate = (dateStr) => {
  if (dateStr === 'Unknown' || !dateStr) return 'Tidak Diketahui';
  
  const d = new Date(dateStr);
  
  const getLocalStr = (dateObj) => {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const db = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${db}`;
  };
  
  const localDatePart = getLocalStr(d);
  const today = getLocalStr(new Date());
  const yesterday = getLocalStr(new Date(Date.now() - 86400000));

  const dayName = d.toLocaleDateString('id-ID', { weekday: 'long' });
  const dateFormatted = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

  if (localDatePart === today) return `Hari Ini — ${dateFormatted}`;
  if (localDatePart === yesterday) return `Kemarin — ${dateFormatted}`;
  return `${dayName}, ${dateFormatted}`;
};

/**
 * Groups a list of transactions by their date (YYYY-MM-DD),
 * sorted chronologically descending (newest first).
 * @param {Array} transactions 
 * @returns {Array<{date: string, transactions: Array}>}
 */
export const groupTransactionsByDate = (transactions = []) => {
  if (!transactions || transactions.length === 0) return [];
  const groups = {};
  transactions.forEach(t => {
    if (!t || !t.date) return;
    const datePart = t.date.split('T')[0];
    if (!groups[datePart]) {
      groups[datePart] = [];
    }
    groups[datePart].push(t);
  });
  return Object.keys(groups)
    .sort((a, b) => new Date(b) - new Date(a))
    .map(date => ({
      date,
      transactions: groups[date]
    }));
};

/**
 * Calculates sum of Income and Expense from a transaction list
 * @param {Array} transactions 
 * @returns {{income: number, expense: number}}
 */
export const calculateGroupTotals = (transactions = []) => {
  let income = 0;
  let expense = 0;
  if (!transactions) return { income, expense };
  transactions.forEach(t => {
    const amt = parseFloat(t.amount || 0);
    if (t.type_name === 'Income') {
      income += amt;
    } else if (t.type_name === 'Expense') {
      expense += amt;
    }
  });
  return { income, expense };
};

/**
 * Formats a thousand separated number string with Indonesian dot notation
 * @param {number|string} val 
 * @returns {string}
 */
export const formatThousandNumber = (val) => {
  if (val === undefined || val === null || val === '') return '';
  return val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

/**
 * Groups expense transactions of the given categories by calendar month,
 * sorted newest month first. Dates are read as calendar dates (no TZ shift).
 * @param {Array} transactions
 * @param {Array} categoryIds
 * @returns {Array<{key:string, year:number, month:number, total:number, days:Array<number>, count:number}>}
 */
export const getMonthlyShoppingSummary = (transactions = [], categoryIds = []) => {
  const ids = new Set((categoryIds || []).map(Number));
  const byMonth = new Map();
  (transactions || []).forEach(t => {
    if (!t || !(t.type_id == 2 || t.type_name === 'Expense')) return;
    if (!ids.has(Number(t.category_id))) return;
    const parts = String(t.date || '').split('T')[0].split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return;
    const [year, month, day] = parts;
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (!byMonth.has(key)) byMonth.set(key, { key, year, month: month - 1, total: 0, daySet: new Set(), count: 0 });
    const row = byMonth.get(key);
    row.total += parseFloat(t.amount || 0);
    row.daySet.add(day);
    row.count += 1;
  });
  return [...byMonth.values()]
    .map(({ daySet, ...row }) => ({ ...row, days: [...daySet].sort((a, b) => a - b) }))
    .sort((a, b) => b.key.localeCompare(a.key));
};

/**
 * Income periods within one calendar month, starting on day 1 and then every
 * `periodDays` days (e.g. 1-10, 11-20, 21-31 for 10 days). A short tail at the
 * end of the month is merged into the last period instead of forming its own.
 * @param {number} year
 * @param {number} month 0-based
 * @param {number} periodDays length of one income period in days
 * @returns {Array<{key:string, startDay:number, endDay:number, startDate:string, endDate:string}>}
 */
export const getIncomePeriods = (year, month, periodDays = 10) => {
  const period = Math.min(31, Math.max(1, parseInt(periodDays) || 10));
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const pad = (n) => String(n).padStart(2, '0');
  const periods = [];
  let start = 1;
  while (start <= daysInMonth) {
    let end = Math.min(start + period - 1, daysInMonth);
    if (end < daysInMonth && daysInMonth - end < period) end = daysInMonth;
    periods.push({
      key: `${year}-${pad(month + 1)}-${pad(start)}`,
      startDay: start,
      endDay: end,
      startDate: `${year}-${pad(month + 1)}-${pad(start)}`,
      endDate: `${year}-${pad(month + 1)}-${pad(end)}`
    });
    start = end + 1;
  }
  return periods;
};

const sumTransactionsInPeriod = (transactions, startDate, endDate, predicate) => {
  let total = 0, count = 0;
  const daySet = new Set();
  (transactions || []).forEach(t => {
    if (!t || !predicate(t)) return;
    const day = String(t.date || '').split('T')[0];
    if (day.length < 10 || day < startDate || day > endDate) return;
    const amount = Number.parseFloat(t.amount || 0);
    if (Number.isFinite(amount)) total += amount;
    daySet.add(Number(day.slice(8, 10)));
    count += 1;
  });
  return { total: Math.round(total), days: [...daySet].sort((a, b) => a - b), count };
};

const isIncomeTransaction = (t) => Number(t.type_id) === 1 || t.type_name === 'Income' || t.type?.name === 'Income';
const isExpenseTransaction = (t) => Number(t.type_id) === 2 || t.type_name === 'Expense' || t.type?.name === 'Expense';

/**
 * Sums income transactions within a calendar period, inclusive.
 * @returns {{total:number, days:Array<number>, count:number}}
 */
export const sumIncomeInPeriod = (transactions = [], startDate, endDate) =>
  sumTransactionsInPeriod(transactions, startDate, endDate, isIncomeTransaction);

/**
 * Sums expense transactions within a calendar period, inclusive. When category
 * IDs are supplied, only those categories are included.
 * @returns {{total:number, days:Array<number>, count:number}}
 */
export const sumExpensesInPeriod = (transactions = [], startDate, endDate, categoryIds = null) => {
  const ids = categoryIds == null ? null : new Set(categoryIds.map(Number));
  return sumTransactionsInPeriod(transactions, startDate, endDate, t =>
    isExpenseTransaction(t) && (!ids || ids.has(Number(t.category_id)))
  );
};

/**
 * Sums expense transactions of the given categories whose calendar date falls
 * between startDate and endDate inclusive (YYYY-MM-DD, compared as strings).
 * @returns {{total:number, days:Array<number>, count:number}}
 */
export const sumShoppingInPeriod = (transactions = [], categoryIds = [], startDate, endDate) =>
  sumExpensesInPeriod(transactions, startDate, endDate, categoryIds || []);

/**
 * Daily allowance for one income period: each period starts fresh with the
 * period's expenses, divided by its remaining days. The daily figure is
 * floored to the nearest Rp 1.000. With remainderOverride, the manually entered
 * remainder is divided by the remaining days instead.
 * @param {{incomeAmount:number, periodDays?:number, expenseTotal?:number, remainingDays?:number, remainderOverride?:number}} opts
 * @returns {{periodIncome:number, remainder:number, daily:number, isOver:boolean, daysRemaining:number}}
 */
export const calculateDailyRecommendation = ({
  incomeAmount = 0,
  periodDays = 10,
  expenseTotal = 0,
  remainingDays = periodDays,
  remainderOverride
}) => {
  const period = Math.min(31, Math.max(1, parseInt(periodDays) || 10));
  const daysRemaining = Math.min(period, Math.max(1, parseInt(remainingDays) || period));
  const periodIncome = Math.round(Number(incomeAmount || 0));
  const remainder = remainderOverride != null
    ? Math.round(Number(remainderOverride))
    : Math.round(periodIncome - Number(expenseTotal || 0));
  return {
    periodIncome,
    remainder,
    daily: remainder > 0 ? Math.floor(remainder / daysRemaining / 1000) * 1000 : 0,
    isOver: remainder < 0,
    daysRemaining
  };
};

/**
 * Parses raw user input string to valid number string or float
 * @param {string} val 
 * @param {number} maxDigits 
 * @returns {number|string}
 */
export const parseNumberInput = (val, maxDigits = 12) => {
  if (!val) return '';
  const clean = val.replace(/\D/g, '').slice(0, maxDigits);
  return clean ? parseFloat(clean) : '';
};
