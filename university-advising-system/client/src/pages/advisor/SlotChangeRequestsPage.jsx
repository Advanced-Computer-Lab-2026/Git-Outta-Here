import React, { useEffect, useState } from 'react';
import SlotChangeRequestsPage from '../../components/common/SlotChangeRequests/SlotChangeRequestsPage';
import { advisorService } from '../../services/advisorService';

/**
 * Req: view / search / filter slot change requests from the advisor's own
 * assigned advising students. Server-side scoping means no advisor filter
 * here — the backend only returns requests for this advisor's advisees.
 */
export default function AdvisorSlotChangeRequestsPage() {
  const [courses, setCourses] = useState([]);

  useEffect(() => {
    let cancelled = false;
    advisorService.getCourses()
      .then((data) => { if (!cancelled) setCourses(Array.isArray(data) ? data : []); })
      .catch(() => { if (!cancelled) setCourses([]); });
    return () => { cancelled = true; };
  }, []);

  return (
    <SlotChangeRequestsPage
      service={advisorService}
      courses={courses}
      detailsBasePath="/advisor/requests/slot-changes"
    />
  );
}
