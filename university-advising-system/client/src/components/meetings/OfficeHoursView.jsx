// Requirements: 149, 150, 154, 155 — the Office Hours page of students, advisors and coordinators

import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import MessageSlot from '../common/Toast/MessageSlot';
import AvailabilityTab from './AvailabilityTab';
import BookingTab from './BookingTab';
import FollowUpsTab from './FollowUpsTab';
import MeetingsTab from './MeetingsTab';
// Advisor feedback (Reqs. 160, 161): students and advisors pick a time for the Coordinator's meetings here. Once booked,
// those meetings are in My Meetings with the type Report (the Coordinator records the outcome on the meeting's details).
import MyCoordinatorMeetingsPage from '../../pages/shared/MyCoordinatorMeetingsPage';
import '../common/ProfileView/AccountProfileView.css';
import '../../pages/administrator/adminUsers.css';
import './meetings.css';

const TABS = {
  student: [
    ['book', 'Book a Meeting', BookingTab],
    ['meetings', 'My Meetings', MeetingsTab],
    ['coordinator', 'Coordinator Meetings', MyCoordinatorMeetingsPage],
    ['follow-ups', 'Follow-up Actions', FollowUpsTab],
  ],
  advisor: [
    ['book', 'Book a Meeting', BookingTab],
    ['meetings', 'My Meetings', MeetingsTab],
    ['coordinator', 'Coordinator Meetings', MyCoordinatorMeetingsPage],
    ['follow-ups', 'Follow-up Actions', FollowUpsTab],
    ['availability', 'My Availability', AvailabilityTab],
  ],
  coordinator: [
    ['availability', 'My Availability', AvailabilityTab],
    ['meetings', 'My Meetings', MeetingsTab],
    ['follow-ups', 'Follow-up Actions', FollowUpsTab],
    ['students', 'Advising Meetings', (props) => <MeetingsTab {...props} scope="students" />],
  ],
};

export default function OfficeHoursView({ role }) {
  const [params, setParams] = useSearchParams();
  const tabs = TABS[role];
  const [key, , Panel] = tabs.find(([id]) => id === params.get('tab')) || tabs[0];

  // A tab puts its main button on the tab row, so the content starts right below it.
  const [actionsSlot, setActionsSlot] = useState(null);

  return (
    <div className="acct-page meetings">
      <div className="meetings__tabbar">
        <div className="acct-tabs" role="tablist" aria-label="Office hours sections">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={id === key}
              className={`acct-tab${id === key ? ' is-active' : ''}`}
              onClick={() => setParams({ tab: id }, { replace: true })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="meetings__tabactions" ref={setActionsSlot} />
      </div>
      <MessageSlot inline />
      <Panel key={key} basePath={`/${role}`} role={role} actionsSlot={actionsSlot} />
    </div>
  );
}
