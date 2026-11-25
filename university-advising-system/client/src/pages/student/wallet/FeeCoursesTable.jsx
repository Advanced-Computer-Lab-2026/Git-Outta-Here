import React from 'react';
import Table from '../../../components/common/Table/Table';
import { courseLines } from '../../../utils/extraHoursFormat';
import { money } from './walletData';

/**
 * The courses an extra-hours fee covers, under the card of Receipt Details and Deferred Payment Details.
 * Three columns so it fits a phone without scrolling sideways: Course (code, name under it), Hours, Subtotal.
 * The settlement record has the courses; the matching request has the per-course prices.
 */
export default function FeeCoursesTable({ record, request }) {
  const lines = courseLines({ courses: record.courses, itemizedCost: request?.itemizedCost });
  return (
    <Table
      columns={[
        {
          key: 'course',
          title: 'Course',
          render: (_, line) => (
            <div className="wallet-cell">
              <span>{line.code}</span>
              {/* Requests saved before the server fix carry the code as the name too, so show the name only when it differs. */}
              {line.name && line.name !== line.code && <span className="wallet-cell__meta">{line.name}</span>}
            </div>
          ),
        },
        { key: 'hours', title: 'Hours', nowrap: true, width: '22%' },
        { key: 'subtotal', title: 'Subtotal', nowrap: true, width: '30%', render: (value) => money(value) },
      ]}
      data={lines.map((line, index) => ({ ...line, id: `${line.code}-${index}` }))}
      keyField="id"
      emptyMessage="No course breakdown was saved for this fee."
    />
  );
}
