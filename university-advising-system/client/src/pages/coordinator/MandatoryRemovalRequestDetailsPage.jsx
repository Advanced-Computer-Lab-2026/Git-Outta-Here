import React from 'react';
import { useParams } from 'react-router-dom';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import MandatoryRemovalRequestDetails from '../../components/common/MandatoryRemoval/MandatoryRemovalRequestDetails';
import { mandatoryCourseService } from '../../services/mandatoryCourseService';

export default function MandatoryRemovalRequestDetailsPage() {
  const { requestId } = useParams();

  return (
    <CoordinatorLayout>
      <MandatoryRemovalRequestDetails requestId={requestId} service={mandatoryCourseService} />
    </CoordinatorLayout>
  );
}
