import React, { useEffect, useState } from 'react';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import SlotChangeRequestsPage from '../../components/common/SlotChangeRequests/SlotChangeRequestsPage';
import { coordinatorService } from '../../services/coordinatorService';

/**
 * Req: view / search / filter advising-student slot change requests.
 * Coordinators see requests from ALL advising students, and get the advisor
 * filter (populated from the advisors directory) and course filter.
 */
export default function CoordinatorSlotChangeRequestsPage() {
  const [advisors, setAdvisors] = useState([]);
  const [courses, setCourses] = useState([]);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      coordinatorService.getAdvisors(),
      coordinatorService.getCourses ? coordinatorService.getCourses() : Promise.resolve([]),
    ]).then(([advisorResult, courseResult]) => {
      if (!cancelled) {
        setAdvisors(Array.isArray(advisorResult.value) ? advisorResult.value : []);
        setCourses(Array.isArray(courseResult.value) ? courseResult.value : []);
      }
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <CoordinatorLayout>
      <SlotChangeRequestsPage
        service={coordinatorService}
        advisors={advisors.map((a) => ({ _id: a._id, name: a.user?.fullName || 'Advisor' }))}
        courses={courses}
        showAdvisorFilter
        detailsBasePath="/coordinator/requests/slot-changes"
      />
    </CoordinatorLayout>
  );
}
