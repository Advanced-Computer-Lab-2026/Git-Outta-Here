import React from 'react';
import ExtraHoursDecisionHistory from './ExtraHoursDecisionHistory';

/**
 * ExtraHoursDetails - Wraps and re-exports ExtraHoursDecisionHistory
 * Ensures any existing or legacy components referencing ExtraHoursDetails
 * render the complete status and decision history per Requirement 95.
 */
export default function ExtraHoursDetails(props) {
  return <ExtraHoursDecisionHistory {...props} />;
}
