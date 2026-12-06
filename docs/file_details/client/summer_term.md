# Summer Term (Req. 129-148)

Server contract: [`docs/api/summer.md`](../../api/summer.md). Workflow: [`docs/extra features/summer_term.md`](../../extra%20features/summer_term.md).

## Shared pieces
| File | What it holds |
| :--- | :--- |
| `services/summerService.js` | Every `/api/summer` call, plus `errorMessage(err, fallback)`. |
| `utils/summerFormat.js` | `dateTime`, `egp`, `isSummerTerm`, `votingStateOf`, `summerPhaseText` (one sentence on where the term stands) and `daysAndTimes`. |

## Administrator
| File | Behavior |
| :--- | :--- |
| `components/administrator/TermForm.jsx` | A Summer name shows a second card, `SummerSettingsCard`, under the term card; suggested dates follow the term start. |
| `components/administrator/SummerSettingsCard.jsx` | Maximum credit hours, minimum votes, seat hold minutes, and date and time for voting start, voting deadline and registration deadline, chosen with the shared `DatePicker` and `TimePicker`. |
| `components/administrator/summerSettings.js` | Defaults (10 votes, 15 minutes), suggested dates, validation messages and the request payload. |
| `pages/administrator/TermsPage.jsx` | Sends the settings with the term. |
| `pages/administrator/OfferingsPage.jsx` | For a Summer term: phase notice, Votes column, statuses `Ineligible to Offer` and `Cancelled` (also in the filter), and adding, deleting and duplicating blocked once the voting list is locked. |
| `pages/administrator/OfferingDetailsPage.jsx` | Shows votes and minimum enrolment; publishing opens `SummerPublishDialog`, and is refused with a message before the voting deadline, below the minimum votes or for a cancelled offering. |
| `components/administrator/SummerPublishDialog.jsx` | `ConfirmDialog` asking for the minimum enrolment (1 to capacity). |

## Student
| File | Route | Behavior |
| :--- | :--- | :--- |
| `pages/student/StudentSummerVoting.jsx` | `/student/summer-voting` | Courses the student may take, checkboxes, Save Vote and Withdraw Vote while voting is open; read-only otherwise. Never shows other votes. |
| `pages/student/StudentSummerRegistration.jsx` | `/student/summer-courses` | "Your Summer Courses" (times, price, status, give up or leave waiting list, Pay) and "Open Courses" (Register, Join Waiting List, Request Course, or why not). No group choice. |
| `pages/student/wallet/TransactionsPage.jsx` | `/student/transactions` | Held Summer seats head "Awaiting payment" with Pay from Wallet (confirmation) and Pay by Card (Stripe); confirms `?summer_session=` and reports `?summer_cancelled=1`; Summer card payments appear under Transactions. |

## Coordinator and advisor
| File | Behavior |
| :--- | :--- |
| `pages/coordinator/SummerFinalizePage.jsx` | `/coordinator/summer-finalize`: votes, status, paid against minimum, capacity, unpaid, waiting and refunded per offering; Finalize Offerings after the registration deadline, with a confirmation. |
| `components/advising/scheduleBuilder/SummerSchedules.jsx` | In Advising Schedules, above the advisee picker: paid Summer courses and times per student with Finalize. Hidden when there are none. |
| `pages/advisor/ExtraHoursRequestsPage.jsx` | Add summer course requests carry a Summer tag; "Awaiting you" filter; forward or decline with a note. |
| `components/common/ExtraHours/ExtraHoursRequestsPage.jsx` | The coordinator approves or rejects forwarded requests (Summer tag, student reason, expiry at the registration deadline, no settlement). |
| `pages/advisor/ExtraHoursRequestPage.jsx` | Summer terms are not offered for extra-hours requests. |

## Notifications
`components/common/NotificationsView/NotificationsView.jsx` opens Summer notices on the matching page: student voting, courses or Payments; administrator Course Offerings; coordinator Summer Finalization.

## Weekly schedule
No Summer page or term switch: the server returns the Summer schedule while the Summer term is active (see `utils/currentSchedule.js`). Before that, Summer course times are listed on Summer Courses.
