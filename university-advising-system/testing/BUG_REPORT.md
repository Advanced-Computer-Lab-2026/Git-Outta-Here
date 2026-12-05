# Bug Report

Started again with the Summer term work (Req. 129-148). Earlier bugs were fixed and are not repeated here. Each fixed bug has a normal passing test.

## Summary

| Severity | Found | Fixed | Open |
| :--- | :---: | :---: | :---: |
| Critical | 0 | 0 | 0 |
| High | 1 | 1 | 0 |
| Medium | 1 | 1 | 0 |
| Low | 1 | 1 | 0 |

## Fixed bugs

| ID | Area | Req | Test case | What was wrong | Severity | Fix |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| BUG-001 | Summer registration | 137 | TC-542 | An offering already marked published in a Summer term (as the seeded ones then were) could be registered, or asked for with an add summer course request, before voting had closed. | High | Registration, the Summer Courses list and add summer course requests also require voting to be closed. |
| BUG-002 | Seed data, graduation plans | 103, 129, 133 | TC-544, TC-545, TC-546 | `Summer 2027` was seeded with 16 offerings already published without a minimum enrolment, which locked the voting settings. | Medium | The offerings are seeded unpublished (a voting list) with slots. Graduation plans may use a Summer course on the voting list; Winter and Spring still need a published offering. |
| BUG-003 | Activity history | 123 | TC-543 | `POST /api/activity` let staff create audit entries by hand. | Low | The route, its handler and the unused client call are removed. |

## Open issues

None.
