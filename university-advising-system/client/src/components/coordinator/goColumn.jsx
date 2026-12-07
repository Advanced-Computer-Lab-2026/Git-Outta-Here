// Last table column for rows that open another page: the same GoArrow the dashboards use
// (grey 32px arrow, beige and outlined when the row is hovered). Styles in advisor-feedback.css.
import React from 'react';
import { GoArrow } from '../../pages/administrator/DashboardHero';

export const goColumn = (show = () => true) => ({
  key: 'go', width: '56px', title: '', render: (_, row) => (show(row) ? <GoArrow /> : null),
});
