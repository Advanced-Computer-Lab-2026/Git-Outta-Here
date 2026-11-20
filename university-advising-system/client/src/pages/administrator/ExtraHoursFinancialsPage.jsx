import React from 'react';
import ExtraHoursFinancialsView from '../../components/common/ExtraHours/ExtraHoursFinancialsView';

/**
 * Administrator: view, search, filter and export extra hours financial records,
 * open a record's details page, and refund / cancel a settled charge.
 */
export default function ExtraHoursFinancialsPage() {
  return (
    <ExtraHoursFinancialsView
      eyebrow="Financials & Fees"
      title="Extra Hours Financial"
      userRole="ADMINISTRATOR"
      hiddenColumns={['request', 'settlementOption', 'reference']}
    />
  );
}
