# Bug Report

Started again with the Summer term work (Req. 129-142). Earlier bugs were fixed and are not repeated here. Each fixed bug has a normal passing test.

## Summary

| Severity | Found | Fixed | Open |
| :--- | :---: | :---: | :---: |
| Critical | 0 | 0 | 0 |
| High | 1 | 1 | 0 |
| Medium | 1 | 0 | 1 |
| Low | 2 | 0 | 2 |

## Fixed bugs

| ID | Area | Req | Test case | What was wrong | Severity | Fix |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| BUG-001 | Summer registration | 135 | TC-542 | An offering already marked published in a Summer term (as the seeded ones are) could be registered, or asked for with an add summer course request, before voting had closed. | High | Registration, the Summer Courses list and add summer course requests also require voting to be closed. |

## Open issues

| ID | Area | Req | What is wrong | Severity |
| :--- | :--- | :--- | :--- | :--- |
| BUG-002 | Seed data | 129, 132 | `Summer 2027` is seeded with 16 offerings already published, without a minimum enrolment. Because published offerings lock the voting settings, the administrator cannot move the seeded voting dates until those offerings are unpublished. The seeded graduation plan and its demo steps use published `Summer 2027` offerings, so changing the seed also touches them. | Medium |
| BUG-003 | Activity history | 123 | `POST /api/activity` lets staff create audit entries by hand, although entries should only be created by the system. | Low |
| BUG-004 | Seed data | 30 | The seeded schedules of the normal students `omar.reda`, `rana.abdelrazek` and `ali.youssef` contain courses with prerequisites, and these students have no transcript records. | Low |
