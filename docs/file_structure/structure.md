# Project File Structure

Top-level layout of the repository. The client and server trees are detailed in [client_structure.md](client_structure.md) and [server_structure.md](server_structure.md).

```text
.
├── AGENTS.md                           # Project guidelines for AI assistants (includes the documentation sync protocol)
├── README.md                           # Project overview: motivation, tech stack, installation, features
├── requirements.xlsx                   # Project requirements specification
├── ai-chat-logs/                       # Logs of AI-assisted work, one folder or file per contributor
├── UI-UX/                              # Design reference images (login page, coordinator dashboard)
├── docs/                               # Project documentation
│   ├── api/                            # HTTP contract per feature (authentication, students, courses, offerings, payments, ...)
│   ├── file_details/                   # Per-feature trace: route -> controller -> service -> model (server) and page -> component -> service (client)
│   │   ├── client/                     # Client feature groups
│   │   └── server/                     # Server feature groups
│   ├── file_structure/                 # File structure documentation
│   │   ├── structure.md                # This file
│   │   ├── client_structure.md         # Every file in client/, generated from the filesystem
│   │   ├── server_structure.md         # Every file in server/
│   │   └── testing_structure.md        # Every file in testing/
│   ├── frontend/                       # Frontend documentation
│   │   ├── page_map.md                 # All pages, URLs and access per role
│   │   └── styling.md                  # Styling conventions: tokens, shared styles, class naming, inline-style rule
│   └── testing/                        # Test guide and seed data summary
├── package-lock.json                   # Repository-level lock file
└── university-advising-system/         # Application workspace (client and server)
    ├── AI_RULES.md                     # Rules for AI assistants (no pushing without permission)
    ├── UI_UX_DESIGN_GUIDELINES.md      # UI/UX design system and de-slop guidelines
    ├── package.json                    # Workspace scripts (dev, build, seed) and workspaces: client, server
    ├── package-lock.json               # Workspace lock file
    ├── invalid_test_courses.csv        # Sample course import file that fails validation
    ├── valid_test_courses.csv          # Sample course import file that passes validation
    ├── client/                         # Frontend application (React 18 + Vite); see client_structure.md
    │   ├── public/                     # Static assets
    │   ├── src/                        # Application source
    │   │   ├── assets/                 # Images and icons
    │   │   ├── components/             # Reusable UI, including the shared layout (components/layout)
    │   │   ├── context/                # React Context providers
    │   │   ├── hooks/                  # Custom hooks
    │   │   ├── pages/                  # Route-level pages per role, each with its own stylesheet
    │   │   ├── routes/                 # Route table and guards
    │   │   ├── services/               # API service layer
    │   │   ├── styles/                 # Design tokens, shared component styles, layout styles, optional themes
    │   │   ├── utils/                  # Helper functions
    │   │   ├── App.jsx                 # Root component
    │   │   ├── index.css               # Base resets
    │   │   └── main.jsx                # Entry point (loads styles/main.css first)
    │   ├── index.html                  # HTML entry point
    │   └── vite.config.js              # Vite configuration (dev server proxies /api to the backend)
    ├── server/                         # Backend application (Node.js / Express / MongoDB); see server_structure.md
    │   ├── config/                     # Database and environment configuration
    │   ├── constants/                  # Status values taken from the requirements
    │   ├── controllers/                # Request handlers
    │   ├── middleware/                 # Authentication, role and error middleware
    │   ├── models/                     # Mongoose schemas
    │   ├── routes/                     # API endpoint definitions
    │   ├── scripts/                    # One-off maintenance and diagnostic scripts (status migration, diagnostics)
    │   ├── seed/                       # Seeding scripts and data
    │   ├── services/                   # Business logic services
    │   ├── uploads/                    # Uploaded files
    │   ├── utils/                      # Backend helpers
    │   ├── validators/                 # Request validation
    │   ├── socket.js                   # Socket.IO setup for live notifications
    │   └── server.js                   # Backend entry point
    ├── testing/                        # Jest tests, TEST_MASTER.xlsx, bug and status reports; see testing_structure.md
    └── refactor-reference/             # Evidence and tooling from the frontend refactor
        ├── before/                     # Baseline screenshots and computed-style snapshots taken before the refactor
        ├── after/                      # Screenshots and snapshots of the current state
        ├── tools/                      # Capture, comparison and codemod scripts (Playwright, pixel diff, per-element style diff)
        ├── README.md                   # Which screenshot shows which standard page
        └── STAGE3_INVENTORY.md         # CSS and code inventory taken before the refactor
```
