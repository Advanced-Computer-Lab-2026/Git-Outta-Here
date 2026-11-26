import React from 'react';
import Table from '../../../components/common/Table/Table';
import { courseLines } from '../../../utils/extraHoursFormat';
import { money } from './walletData';

/**
 * The courses an extra-hours fee covers, in the Courses tab of FeeDetailsCard (Receipt, Refund and Deferred Payment
 * Details). The same table as the Requested courses tab of Extra Hours Financials: Course, Name, Course Type, Hours,
 * Price per hour, Subtotal, and a Total row. The settlement record has the courses; the matching request has the
 * per-course prices.
 */
export default function FeeCoursesTable({ record, request }) {
  const lines = courseLines({ courses: record.courses, itemizedCost: request?.itemizedCost });
  if (lines.length === 0) {
    return <p className="eh-financials__empty">No course breakdown was saved for this fee.</p>;
  }
  const totalHours = lines.reduce((sum, line) => sum + (Number(line.hours) || 0), 0);
  const total = request?.itemizedCost?.totalCost ?? lines.reduce((sum, line) => sum + (Number(line.subtotal) || 0), 0);
  return (
    <Table
      columns={[
        { title: 'Course', key: 'course', nowrap: true },
        { title: 'Name', key: 'name', minWidth: 180 }, // so a narrow screen scrolls the table instead of breaking the name letter by letter
        { title: 'Course Type', key: 'type', nowrap: true },
        { title: 'Hours', key: 'hours', nowrap: true },
        { title: 'Price per hour', key: 'rate', nowrap: true },
        { title: 'Subtotal', key: 'amount', nowrap: true, minWidth: 160 }, // room for the history icon at the right edge
      ]}
      data={[
        ...lines.map((line, index) => ({
          key: `${line.code}-${index}`,
          course: line.code,
          // Requests saved before the server fix carry the code as the name too, so show the name only when it differs.
          name: line.name && line.name !== line.code ? line.name : '—',
          type: line.isRepeated ? 'Repeated' : 'New',
          hours: line.hours,
          rate: money(line.rate),
          amount: money(line.subtotal),
        })),
        { key: 'total', course: 'Total', name: '', type: '', hours: totalHours, rate: '', amount: money(total), isTotal: true },
      ]}
      keyField="key"
      className="eh-financials__receipt"
      rowClassName={(row) => (row.isTotal ? 'is-total' : '')}
    />
  );
}
