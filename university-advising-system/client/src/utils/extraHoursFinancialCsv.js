import { financialStatus } from './extraHoursFormat';

const csvCell = (value) => {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

const formatDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
};

const formatLabel = (value) => {
  if (!value) return '';
  return String(value)
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
};

export function exportExtraHoursFinancialCsv(records) {
  const headers = [
    'Student ID',
    'Student Name',
    'Student Email',
    'Reference',
    'Requested Hours',
    'Amount (EGP)',
    'Settlement Option',
    'Settlement Status',
    'Courses',
    'Course Breakdown',
    'Created Date',
    'Relevant Date',
  ];
  const rows = records.map((record) => {
    const breakdown = record.itemizedCost?.subtotals || [];
    return [
      record.student?.studentId,
      record.student?.user?.fullName,
      record.student?.user?.email,
      record._id ? `REF-${record._id.slice(-6).toUpperCase()}` : '',
      record.requestedCreditHours,
      record.itemizedCost?.totalCost,
      formatLabel(record.settlementOption),
      financialStatus(record),
      breakdown.map((item) => item.courseCode).filter(Boolean).join('; '),
      breakdown.map((item) => {
        const hours = item.creditHours == null ? '' : `${item.creditHours} hrs`;
        const subtotal = item.subtotal == null ? '' : `EGP ${item.subtotal}`;
        return [item.courseCode, hours, subtotal].filter(Boolean).join(' - ');
      }).join('; '),
      formatDate(record.createdAt),
      formatDate(record.updatedAt || record.createdAt),
    ];
  });
  const csv = [headers, ...rows]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `extra-hours-financial-records-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
