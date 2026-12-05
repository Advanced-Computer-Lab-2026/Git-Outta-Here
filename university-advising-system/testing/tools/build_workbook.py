"""Builds testing/TEST_MASTER.xlsx from the original test-case workbook, the approved new cases,
the seed data and the automated tests (any `TC-xxx` token found in testing/**/*.test.js).

Usage (from the repo root):
    python -X utf8 university-advising-system/testing/tools/build_workbook.py "<path to test cases - ACL.xlsx>"
Needs: openpyxl.
"""
import glob
import html
import json
import os
import re
import sys
import zipfile

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SEED = os.path.join(ROOT, 'server', 'seed', 'data')
TESTING = os.path.join(ROOT, 'testing')
SRC = sys.argv[1] if len(sys.argv) > 1 else r'C:\Users\rodai\Downloads\test cases - ACL.xlsx'

ADMIN = ('albus.dumbledore@guc.edu.eg', 'admin123')
COORD = ('minerva.mcgonagall@guc.edu.eg', 'cordin123')
ADV = 'Advisor: mina.abdelmassih@guc.edu.eg / Advisor@123'
PW = 'Password123!'


# --------------------------------------------------------------------------- source workbook
def read_source(path):
    z = zipfile.ZipFile(path)
    ss = [html.unescape(re.sub(r'<[^>]+>', '', s)) for s in re.findall(r'<si>.*?</si>', z.read('xl/sharedStrings.xml').decode('utf8'), re.S)]
    names = [html.unescape(n) for n in re.findall(r'<sheet [^>]*name="([^"]+)"', z.read('xl/workbook.xml').decode())]
    data = {}
    for i, name in enumerate(names, 1):
        sh = z.read(f'xl/worksheets/sheet{i}.xml').decode('utf8')
        rows = []
        for r in re.findall(r'<row [^>]*>(.*?)</row>', sh, re.S):
            d = {}
            for col, attr, body in re.findall(r'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(.*?)</c>)', r, re.S):
                v = re.search(r'<v>(.*?)</v>', body or '')
                if v:
                    d[col] = re.sub(r'\s+', ' ', ss[int(v.group(1))] if 't="s"' in attr else v.group(1)).strip()
            if d:
                rows.append(d)
        data[name] = rows
    return data


# --------------------------------------------------------------------------- test data per requirement
DATA = {
    '1': 'Student: nadia.hassan@student.guc.edu.eg / ' + PW + ' (normal); ahmed.ali@student.guc.edu.eg (advising). Advisor: mina.abdelmassih@guc.edu.eg / Advisor@123. Inactive: hossam.medhat@student.guc.edu.eg / ' + PW + ', filius.flitwick@guc.edu.eg / Advisor@123',
    '2': 'ahmed.ali@student.guc.edu.eg (OTP goes to the console/mail fallback); non-GUC email: someone@gmail.com',
    '3': 'Any seeded account; token from POST /api/auth/login',
    '4': 'Student ahmed.ali (67-10001) and sara.hassan (67-10002) for the IDOR check; advisor mina.abdelmassih; coordinator ' + COORD[0],
    '5': 'Any account with notifications (seeded demo notifications for the five main accounts, or create via events); second user for the leak check',
    '6': 'Coordinator ' + COORD[0] + ' / ' + COORD[1] + '; Administrator ' + ADMIN[0] + ' / ' + ADMIN[1],
    '7': 'Coordinator; search 67-10001, "Ahmed", "ahmed.ali@student.guc.edu.eg", garbage "zzzz"',
    '8': 'Coordinator; filters: type ADVISING/NORMAL, advisor Mina Abdelmassih, major CS/DMET, semester 3/5/7/9, standing PROBATION, status Draft/Processed',
    '9': 'Coordinator; open 67-10001 (advising) and 70-20001 (normal)',
    '10': 'Administrator; target student hossam.medhat (inactive) and ahmed.ali (active); target advisor filius.flitwick (inactive)',
    '11': 'Coordinator; registered staff not yet advisors: severus.snape@guc.edu.eg, dimitri.blaiddyd@guc.edu.eg; student email ahmed.ali@student.guc.edu.eg for the negative case',
    '12': 'Coordinator; remove mina.abdelmassih@guc.edu.eg (has activity history on 67-10001); unknown: nobody@guc.edu.eg',
    '13': 'Coordinator adds severus.snape@guc.edu.eg then removes; mail goes to console fallback in test',
    '14': 'Coordinator; reassign 67-10002 (Sara, Mariam Fahmy) to Kirollos Emad; draft owner changes',
    '15': 'ahmed.ali (advisor Mina Abdelmassih); a student with no advisor: create via factory',
    '16': 'Administrator; term dates via factory (Winter 2026 is ACTIVE with relative dates)',
    '17': 'Administrator; update Winter 2026 deadlines',
    '18': 'Administrator; new course XYZ 999; duplicate code CSEN 102',
    '19': 'Administrator; courses CSEN 102, MATH 103',
    '20': 'Administrator; course CSEN 102',
    '21': 'Administrator; unused course (factory), CSEN 102 referenced by offerings',
    '22': 'Administrator; term Winter 2026; course CSEN 102; slots lecture/tutorial/lab',
    '23': 'Administrator; offerings of Winter 2026 (46 published, 3 draft in seed)',
    '24': 'Administrator; source Spring 2026, target Spring 2027 (seed has 4 demo offerings incl. room and instructor conflicts)',
    '25': 'Administrator; any Winter 2026 offering slot (capacity/assigned counts from seed)',
    '26': 'Administrator; slot with and without assigned students',
    '27': 'Administrator; draft offering vs published offering used by a processed schedule',
    '28': 'Coordinator; major CS, semester 1, study group 1, term Winter 2026',
    '29': 'Coordinator; existing template (seed creates CS sem 1 groups 1-3, CS sem 7 groups 1-2 and DMET sem 3 group 1)',
    '30': 'Coordinator; normal students nadia.hassan (70-20001), rania.mostafa (67-20003, unassigned)',
    '31': 'Normal 70-20001; advising 67-10001 (processed) and 67-10002 (draft); advisor mina; admin albus',
    '32': 'Normal 70-20001 (registered courses); advising 67-10001',
    '33': 'Normal 70-20001, course CSEN 102; another student for the denied case',
    '34': 'Normal 70-20001 (CS sem 1 group 1) - groups 2 and 3 have the same course set',
    '35': 'Normal 70-20001 requests swap to group 2; second request must be blocked',
    '36': 'Viewer 70-20012 (CS sem 1 group 2) sees the request from 70-20001 whose desired group is 2',
    '37': 'Requester 70-20001, completer 70-20012; two completers for the concurrency case 70-20012 and 70-20013',
    '38': 'Normal 70-20001; Open/Completed/Withdrawn/Expired requests built by the test (the seed also has Open, Completed and Withdrawn ones)',
    '39': 'Normal 70-20001 with an Open request; another student for the denied case',
    '40': 'Advising 67-10002 with schedule Ready for Student Review (factory); course/slot from the draft',
    '41': 'Advising 67-10002; requests in each status via factory',
    '42': 'Advising 67-10002 Pending request; another student for the denied case',
    '43': 'Advisor mina (assigned students 67-10001, 64-10003, 58-10005, 58-10011, 61-10100, 58-10101) and mariam.fahmy; coordinator sees all',
    '44': 'Coordinator; search 67-10002, "Sara", course code',
    '45': 'Coordinator; filter status, advisor, course, submission date',
    '46': 'Coordinator; open a request from the results',
    '47': 'Advisor mina; request on a slot with a full alternative and one with a clash (factory)',
    '48': 'Advisor mariam.fahmy (assigned to 67-10002) approves; mina for the not-assigned case; coordinator may decide any',
    '49': 'Normal 70-20001; advising 67-10001 (processed)',
    '50': 'Advisor mina; list shows all 16 advising students incl. other advisors\'',
    '51': 'Advisor mina; search 67-10002, "Sara", sara.hassan@student.guc.edu.eg, malformed 6710002',
    '52': 'Advisor mina; filters advisor/major/reason/status/pending type; self-filter "Mina Abdelmassih"',
    '53': 'Advisor mina opens 67-10002 (assigned to Mariam Fahmy)',
    '54': 'Advisor/coordinator; student 67-10001 history; student 67-10002 requests 67-10001 (denied)',
    '55': 'Student 67-10001 academic year 2025-2026; another student for the denied case',
    '56': 'Student 67-10001 PDF; another student for the denied case',
    '57': 'Advising 67-10002; normal 70-20001 (denied); before/after deadline via term factory',
    '58': 'Advisor mariam.fahmy views 67-10002 preferences (seeded: Ahmed Ali and Sara Hassan have preferences); 70-10006 has none',
    '59': 'Allowance: 67-10001 (sem3, 34), 64-10003 (sem5 probation 3.70 -> 23), 61-10100 (sem7, 28), 58-10010 (sem9, 24); probation sem3 67-10002/67-10007 (-> 26); sem7 61-10104 (-> 21); sem9 58-10005 (-> 18); GPA 3.69 67-10103; bachelor: 61-10004/58-10010/58-10011/61-10100/58-10102 eligible, 58-10101 (3 failed) not',
    '60': 'Advisor mina; eligible 61-10100, ineligible 67-10001',
    '61': 'Advisor mina; 67-10002 (failed + unattended); approved removal via factory',
    '62': 'Advisor mariam.fahmy; 70-10006 (no preferences) and 67-10002 (preferences)',
    '63': 'Advisor mina; 67-10001 (34 hours)',
    '64': 'Advisor mina; > 157 hrs: 58-10005; exactly 157: 61-10004; 1-2 failed: 67-10001/67-10002; 3 failed: 58-10101',
    '65': 'Coordinator; requests created by advisor mina',
    '66': 'Coordinator; search 67-10001, course code, advisor name/email',
    '67': 'Coordinator; filter advisor, status, submission date',
    '68': 'Coordinator; open a request from the results',
    '69': 'Coordinator; pending removal request (factory) for a course in 67-10002\'s draft',
    '70': 'Advisor mina; 67-10001 in Winter 2026',
    '71': 'Advisor mariam.fahmy; 67-10002 draft (seeded draft with EDPT 201, CHEMt 102, MATH 301)',
    '72': 'Advisor mariam.fahmy; 67-10002 draft',
    '73': 'Advisor mina; 67-10001 (allowance 34 + approved extra 4 via factory)',
    '74': 'Advisor mariam.fahmy; 67-10002 draft; second advisor for the concurrent edit',
    '75': 'Advisor; any Winter 2026 offering with lecture/tutorial/lab slots',
    '76': 'Advisor; 67-10002 draft; last-seat slot via factory',
    '77': 'Advisor; assigned slot in 67-10002 draft',
    '78': 'Advisor; assigned slot in 67-10002 draft',
    '79': 'Advisor; drafts built per validation type via factory',
    '80': 'Advisor; complete valid draft via factory; incomplete 67-10002',
    '81': 'Advisor; ready schedule with no pending items; one with a Pending slot-change request',
    '82': 'Advisor; processed schedule 67-10001; reason text required',
    '83': 'Advisor mina requests for 67-10001 (non-probation); probation 67-10002 (blocked); graduating-within-1-year 58-10005 (sem 9)',
    '84': 'Coordinator; seeded request #673c00000000000000000312 (DMET 501, 4 h, 3,200 EGP) plus factory requests',
    '85': 'Coordinator; student ID 67-10001; malformed 6710001',
    '86': 'Coordinator; advisor, decision, settlement option, settlement status',
    '87': 'Coordinator; Pending request via factory (approve and reject)',
    '88': 'Student 67-10001; student 67-10002 for the denied case',
    '89': 'Student 67-10001 (wallet 5,000 EGP; payment and refund rows via factory)',
    '90': 'Student 67-10001; approved request (factory); wallet balance via factory',
    '91': 'Student 67-10001; wallet 5,000 / exact amount / 1 EGP short via factory; gateway sandbox card 4242424242424242',
    '92': 'Student 67-10001; approved request (factory) -> Deferred to Next Installment',
    '93': 'Student 67-10001; gateway failure (card 4000000000000002) then retry with 4242424242424242',
    '94': 'Student 67-10001; paid and deferred requests',
    '95': 'Student 67-10001, advisor mina, coordinator',
    '96': 'Advisor mina; Pending vs Approved request',
    '97': 'Student 67-10001 with 3+ requests (factory)',
    '98': 'Coordinator / Administrator; seeded deferred charge plus factory records',
    '99': 'Coordinator; search 67-10001, request ID, transaction reference, deferred reference',
    '100': 'Coordinator; date range, settlement option, status',
    '101': 'Coordinator; open a financial record',
    '102': 'Coordinator; paid request, deferred request, already refunded request (factory)',
    '103': 'Advisor mina; 58-10005 (Youssef: 1 failed, semester 9) for plans; term seasons Winter/Spring/Summer',
    '104': 'Advisor mina (creator); advisor mariam.fahmy (not creator)',
    '105': 'Advisor mina (creator); draft and submitted plans',
    '106': 'Advisor mina creates draft; coordinator, student 58-10005, advisor mariam.fahmy must not see it',
    '107': 'Advisor mina; complete plan; plan with approved exit exam',
    '108': 'Advisor mina; 58-10005 (exactly one failed course); 58-10102 (two failed) negative',
    '109': 'Coordinator; pending exit-exam request',
    '110': 'Advisor mina; coordinator',
    '111': 'Coordinator; status, advisor, submission date',
    '112': 'Coordinator; 58-10005, advisor name/email',
    '113': 'Coordinator; submitted plan (factory)',
    '114': 'Student 58-10005; accepted vs rejected plan',
    '115': 'Student 58-10005; exit-exam request',
    '116': 'Student 70-20001 (processed schedule); Google OAuth is mocked in tests; term Winter 2026 teaching dates',
    '117': 'Normal 70-20001 (swap events); advising 67-10002 (review/slot events); events via notificationService',
    '118': 'Salma 64-10003 (Winter 2025 PROBATION in standing history); run npm run seed again to repeat the manual demo',
    '119': 'Advisor mina; assignment, slot-change submit/withdraw for 67-10001',
    '120': 'Coordinator; graduation plan submitted, exit exam, removal, extra hours, reversal',
    '121': 'Advisor mina / coordinator; open schedule of 67-10002; advising deadline is seeded 6 days ahead (inside the reminder window); run npm run seed again to repeat the demo',
    '122': 'Coordinator; all seeded workflow states plus factory states',
    '123': 'Coordinator / Administrator; seeded activity logs from studentSchedules.json, activityHistory.json and advisingSchedules.json; process/reopen 67-10001',
    '124': 'Coordinator; action type PROCESSED/REOPENED, date range',
    '125': 'Coordinator; student ID, staff name or email',
    '126': 'Coordinator; export current history view',
    '127': 'Coordinator; export filtered financial records',
    '128': 'Administrator; valid_test_courses.csv and invalid_test_courses.csv (testing/data)',
    '129': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '130': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '131': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '132': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '133': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '134': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '135': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '136': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '137': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '138': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '139': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '140': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '141': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
    '142': 'Advising students ahmed.ali, sara.hassan, salma.elghroury (advisor mina); seeded Summer 2027 term re-dated by the test; courses built by factories',
}
OVERRIDES = {
    'TC-005': 'hossam.medhat@student.guc.edu.eg / ' + PW + ' (INACTIVE) and filius.flitwick@guc.edu.eg / Advisor@123 (INACTIVE)',
    'TC-408': 'Omar Samy Fouad 67-10103 (omar.samy@student.guc.edu.eg / ' + PW + '), GPA 3.69, semester 3',
    'TC-406': 'Nadine Karim Salem 61-10104 (nadine.karim@student.guc.edu.eg / ' + PW + '), probation, semester 7',
    'TC-404': 'Sara Hassan 67-10002 (sem 3, probation) or Hazem Magdy 67-10007',
    'TC-405': 'Salma Ahmed 64-10003 (sem 5, probation, GPA 3.70)',
    'TC-407': 'Youssef Ayman 58-10005 (sem 9, probation)',
    'TC-420': 'Youssef Ayman 58-10005 (183 completed hours)',
    'TC-421': 'Nour Essam 61-10004 (exactly 157 completed hours)',
}

# test cases that cannot be automated against the backend
MANUAL_IDS = {'TC-012', 'TC-241', 'TC-255', 'TC-214', 'TC-215', 'TC-342', 'TC-343'}
MANUAL_NOTE = {
    'TC-012': 'Browser back button: UI only. Backend half (no cached access without a token) is covered by TC-011.',
    'TC-241': 'Weekly grid layout is UI. The backend returns the slots and days off; covered by TC-064.',
    'TC-255': 'PDF vs on-screen comparison is manual; the backend PDF generation is covered by TC-099.',
    'TC-214': 'The export is built in the browser (client utility); the history data it exports is covered by TC-211 and TC-212.',
    'TC-215': 'The export is built in the browser (client utility extraHoursFinancialCsv); the data is covered by TC-174 and TC-176.',
    'TC-342': 'Client-side export; the displayed rows come from the history endpoint covered by TC-212/TC-213.',
    'TC-343': 'Client-side export; the filtered rows come from the financial-records endpoint covered by TC-176.',
}

AMBIGUITIES = [
    ('TC-044', '21', 'Block deletion of a course referenced by an offering', 'Test current behavior; report if it differs'),
    ('TC-238', '29', 'Block removing a course that has enrolled students', 'Test current behavior; report if it differs'),
    ('TC-261', '57', 'Test the current backend behavior at the exact deadline and record it as the rule', 'Report'),
    ('TC-276', '74', 'Test current behavior; report silent corruption if it occurs', 'Report'),
    ('TC-102', '51', 'Malformed ID returns no match / validation hint, not a server error', ''),
    ('TC-229', '22', 'Not in the requirements - dropped', 'Dropped (no automated test)'),
    ('TC-230', '22', 'Kept: capacity must be greater than 0', ''),
    ('TC-232', '25', 'Kept: start time must be before end time', ''),
    ('TC-233', '25', 'Not in the requirements (room is free text) - dropped', 'Dropped (no automated test)'),
    ('TC-278', '80', 'The backend only has blocking validation issues; there is no non-blocking category to test. Dropped - confirm if a non-blocking category is wanted', 'Dropped (no automated test)'),
    ('TC-243', '32', 'Re-scoped: the server computes the total credit hours', ''),
    ('TC-251', '43', 'Detail view denied for an Advisor who is not assigned', ''),
    ('TC-227', '14', 'Kept, confirm: previous advisor loses edit access', ''),
]
DUPLICATES = [('TC-016', 'TC-348'), ('TC-183', 'TC-311'), ('TC-184', 'TC-312'), ('TC-206', 'TC-331'),
              ('TC-209', 'TC-334'), ('TC-196', 'TC-319'), ('TC-197', 'TC-320')]

HEADER_FILL = PatternFill('solid', fgColor='222222')
HEADER_FONT = Font(bold=True, color='FFFFFF')


def write_sheet(wb, title, header, rows, widths=None):
    ws = wb.create_sheet(title[:31])
    ws.append(header)
    for r in rows:
        ws.append(r)
    for c in ws[1]:
        c.fill, c.font = HEADER_FILL, HEADER_FONT
    ws.freeze_panes = 'A2'
    ws.auto_filter.ref = ws.dimensions
    for i, h in enumerate(header, 1):
        w = (widths or {}).get(h, 18)
        ws.column_dimensions[get_column_letter(i)].width = w
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical='top')
    return ws


def scan_tests():
    found = {}
    for f in glob.glob(os.path.join(TESTING, '**', '*.test.js'), recursive=True):
        txt = open(f, encoding='utf8').read()
        for tc in set(re.findall(r'\b(?:TC-\d{3}|DB-\d{2}|X-\d{2})\b', txt)):
            found.setdefault(tc, set()).add(os.path.relpath(f, TESTING).replace('\\', '/'))
    return found


def main():
    src = read_source(SRC)
    proposed = json.load(open(os.path.join(TESTING, 'data', 'proposed_test_cases.json'), encoding='utf8'))
    automated = scan_tests()
    dropped = {a for a, *_ in AMBIGUITIES if a in ('TC-229', 'TC-233', 'TC-278')}

    rows = []
    for sheet, items in src.items():
        for d in items:
            if d.get('A', '').startswith('TC-'):
                rows.append([d['A'], 'Original', sheet, d.get('B', '').replace('.0', ''), d.get('C', ''), d.get('D', ''),
                             d.get('E', ''), d.get('F', ''), d.get('G', '')])
    for t in proposed:
        rows.append([t['id'], 'New (approved)', 'Gap analysis', t['req'], t['type'], t['pre'], t['steps'], t['expected'], t['priority']])

    out = []
    for r in rows:
        tid, req = r[0], r[3]
        first = re.findall(r'\d+', req)[0] if re.findall(r'\d+', req) else ''
        data = OVERRIDES.get(tid) or DATA.get(first, '')
        if tid in automated:
            status, files = 'Automated', ', '.join(sorted(automated[tid]))
        elif tid in dropped:
            status, files = 'Dropped', ''
        elif tid in MANUAL_IDS:
            status, files = 'Manual only', ''
        else:
            status, files = 'Pending', ''
        note = MANUAL_NOTE.get(tid, '')
        for a, _req, res, _x in AMBIGUITIES:
            if a == tid:
                note = 'Resolution: ' + res
        for a, b in DUPLICATES:
            if tid == b:
                note = f'Duplicate of {a}; covered by the same test'
        out.append(r + [data, status, files, note])

    wb = Workbook()
    wb.remove(wb.active)
    readme = wb.create_sheet('README')
    for line in [
        'Test master workbook - University Advising System (generated; do not edit by hand)',
        'Source: test cases - ACL.xlsx (349 original cases) + 158 approved gap-analysis cases (TC-350 to TC-509) + 33 Summer term cases (TC-510 to TC-542, Reqs 129-142).',
        'Regenerate: python -X utf8 testing/tools/build_workbook.py "<path to test cases - ACL.xlsx>"',
        'Automation status comes from scanning testing/**/*.test.js for TC-xxx tokens in test names.',
        'Run the tests: npm --prefix server run test  (in-memory MongoDB, seeded with server/seed/seed.js; no dev data is touched).',
        'Test Accounts and Seed Reference list the exact users, passwords and IDs. State-specific data a test needs is built by the test factories, as noted per case.',
        'Statuses follow requirements.xlsx (server/constants/statuses.js). Reqs 129-142 are described in docs/requirements/summer_term.md.',
    ]:
        readme.append([line])
    readme.column_dimensions['A'].width = 160
    readme['A1'].font = Font(bold=True, size=13)

    header = ['Test ID', 'Source', 'Original sheet', 'Req', 'Type', 'Preconditions', 'Steps', 'Expected result', 'Priority',
              'Test data (accounts, IDs)', 'Automation', 'Automated in', 'Notes']
    write_sheet(wb, 'Test Cases', header, out, {'Test ID': 10, 'Source': 14, 'Original sheet': 22, 'Req': 8, 'Type': 11,
                                                 'Preconditions': 32, 'Steps': 38, 'Expected result': 40, 'Priority': 9,
                                                 'Test data (accounts, IDs)': 55, 'Automation': 12, 'Automated in': 34, 'Notes': 36})

    # accounts
    acc = [['ADMINISTRATOR', 'Albus Dumbledore', ADMIN[0], ADMIN[1], '', '', 'ACTIVE']]
    acc.append(['COORDINATOR', 'Minerva McGonagall', COORD[0], COORD[1], '', '', 'ACTIVE'])
    for a in json.load(open(os.path.join(SEED, 'advisors.json'), encoding='utf8')):
        acc.append(['ADVISOR', a['name'], a['email'], a['password'], '', '', a['status']])
    for s in json.load(open(os.path.join(SEED, 'advisingStudents.json'), encoding='utf8')):
        acc.append(['STUDENT (advising)', s['fullName'], s['email'], s['password'], s['studentId'], s['advisorEmail'], s['status']])
    for s in json.load(open(os.path.join(SEED, 'normalStudents.json'), encoding='utf8')):
        acc.append(['STUDENT (normal)', s['fullName'], s['email'], s['password'], s['studentId'], '', s['status']])
    write_sheet(wb, 'Test Accounts', ['Role', 'Name', 'Email', 'Password', 'Student ID', 'Advisor email', 'Status'], acc,
                {'Role': 20, 'Name': 26, 'Email': 40, 'Password': 16, 'Student ID': 12, 'Advisor email': 34, 'Status': 10})

    # seed reference: advising students with failed counts / hours
    courses = {c['courseCode']: c['creditHours'] for c in json.load(open(os.path.join(SEED, 'course.json'), encoding='utf8'))}
    trans = {t['studentEmail']: t['records'] for t in json.load(open(os.path.join(SEED, 'transcripts.json'), encoding='utf8'))}
    ref = []
    for s in json.load(open(os.path.join(SEED, 'advisingStudents.json'), encoding='utf8')):
        recs = trans.get(s['email'], [])
        failed = sum(1 for r in recs if r['status'] == 'FAILED')
        unatt = sum(1 for r in recs if r['status'] == 'UNATTENDED')
        hrs = sum(courses.get(r['courseCode'], 0) for r in recs if r['status'] == 'COMPLETED')
        ref.append([s['studentId'], s['fullName'], s['currentSemester'], s['major'], s['gpa'], s['academicStanding'],
                    s['advisorEmail'], s['advisingReason'], s['workflowStatus'], failed, unatt, hrs])
    write_sheet(wb, 'Seed - Advising Students',
                ['Student ID', 'Name', 'Semester', 'Major', 'GPA', 'Standing', 'Advisor', 'Advising reason', 'Workflow status',
                 'Failed courses', 'Unattended', 'Completed hours'], ref, {'Name': 24, 'Advisor': 34, 'Advising reason': 36})

    terms = [[t['name'], t['status'], t['termStart'][:10], t['teachingStart'][:10], t['teachingEnd'][:10], t['advisingDeadline'][:10],
              t['scheduleSwapDeadline'][:10], 'relative to the seed run date' if t['status'] == 'ACTIVE' else 'fixed'] for t in
             json.load(open(os.path.join(SEED, 'academicTerm.json'), encoding='utf8'))]
    write_sheet(wb, 'Seed - Terms', ['Term', 'Status', 'Start', 'Teaching start', 'Teaching end', 'Advising deadline', 'Swap deadline', 'Dates'], terms)

    adds = [
        ['S1', 'Active term dates relative to the seed run date', 'Applied (seed.js activeTermDates)', 'Reqs 16, 17, 35, 40, 57'],
        ['S2', 'Inactive accounts: student 67-20014 (hossam.medhat) and advisor filius.flitwick', 'Applied', 'TC-005, TC-026, TC-350'],
        ['S3', 'Advising reasons renamed to the Req 59 list (Probation, More than two failed courses in a season, Unattended courses, Transfer from another major/university)', 'Applied. "Undeclared major" cannot be seeded: Student.major is required (CS or DMET)', 'Req 59, TC-265, TC-409'],
        ['S4', 'Advising student 67-10103 (Omar Samy Fouad), GPA 3.69, semester 3', 'Applied', 'TC-408'],
        ['S5', 'Advising student 61-10104 (Nadine Karim Salem), probation, semester 7', 'Applied', 'TC-406'],
        ['S6-S9', 'Pending and resolved requests, workflow variety, full slots, wallet amounts, plans', 'Seeded for manual demos; tests clear what they need to start without and build the rest with factories', 'Reqs 36-48, 64-69, 91-93, 103-115'],
    ]
    write_sheet(wb, 'Seed - Additions', ['ID', 'Change', 'Status', 'Used by'], adds, {'Change': 80, 'Status': 52, 'Used by': 30})

    write_sheet(wb, 'Gap - Resolutions', ['Test ID', 'Req', 'Resolution', 'Outcome'], [list(a) for a in AMBIGUITIES], {'Resolution': 70, 'Outcome': 36})

    nfr = []
    for sheet, label in (('Non-functional', 'NFR'), ('Seeding', 'DB'), ('Cross-Cutting  Edge & Security', 'X')):
        for d in src[sheet][1:]:
            tid = d.get('A', '')
            if not tid or tid.startswith('TC-'):
                continue
            if label == 'NFR':
                what, exp = f"{d.get('B','')}: {d.get('C','')}", d.get('D', '')
                auto = 'Manual only (UX/UI)'
            elif label == 'DB':
                what, exp = d.get('B', ''), d.get('C', '')
                if tid == 'DB-01': exp = '16 advising students (14 original + 67-10103, 61-10104), each with ID, full name, GPA, faculty MET, major CS/DMET, standing, enrollment status'
                if tid == 'DB-04': exp = '7 advisor accounts (6 active + 1 inactive, filius.flitwick)'
                auto = 'Automated' if tid in automated else 'Pending'
            else:
                what, exp = d.get('B', ''), d.get('C', '')
                auto = 'Automated' if tid in automated else ('Manual / partly (see notes)' if tid in ('X-06', 'X-08') else 'Pending')
            nfr.append([tid, what, exp, auto, ', '.join(sorted(automated.get(tid, [])))])
    write_sheet(wb, 'NFR - DB - Cross-cutting', ['ID', 'Scenario', 'Expected', 'Automation', 'Automated in'], nfr,
                {'Scenario': 60, 'Expected': 60, 'Automation': 24, 'Automated in': 34})

    # traceability
    trace = {}
    for r in out:
        for n in re.findall(r'\d+', r[3]):
            if 1 <= int(n) <= 142:
                trace.setdefault(int(n), []).append(r)
    tr_rows = []
    for n in range(1, 143):
        cs = trace.get(n, [])
        tr_rows.append([n, len(cs), sum(1 for c in cs if c[10] == 'Automated'), sum(1 for c in cs if c[10] == 'Pending'),
                        sum(1 for c in cs if c[10] in ('Manual only', 'Dropped')), ', '.join(c[0] for c in cs)])
    write_sheet(wb, 'Traceability', ['Req', 'Cases', 'Automated', 'Pending', 'Manual/Dropped', 'Test IDs'], tr_rows, {'Test IDs': 100})

    # fixed bugs (the 7-column rows of BUG_REPORT.md)
    bug_rows = []
    report = open(os.path.join(TESTING, 'BUG_REPORT.md'), encoding='utf8').read()
    for line in report.splitlines():
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells) == 7 and re.match(r'BUG-\d+$', cells[0]):
            bug_rows.append([cells[0], cells[1], cells[2], cells[3], cells[4], cells[5], cells[6], 'Fixed'])
    write_sheet(wb, 'Fixed Bugs', ['Bug', 'Area', 'Req', 'Test cases', 'What was wrong', 'Severity', 'Fix', 'Status'], bug_rows, {'What was wrong': 70, 'Fix': 70, 'Test cases': 28})

    path = os.path.join(TESTING, 'TEST_MASTER.xlsx')
    wb.save(path)
    tot = len(out)
    print(path, tot, 'cases;', sum(1 for r in out if r[10] == 'Automated'), 'automated;', sum(1 for r in out if r[10] == 'Pending'), 'pending')


if __name__ == '__main__':
    main()
