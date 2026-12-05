# Project File Structure

Top-level layout of the repository. The client and server trees are detailed in [client_structure.md](client_structure.md) and [server_structure.md](server_structure.md).

```text
.
├── AGENTS.md                           # Instructions for AI agents: no git commands, update docs after every change, conventions, documentation sync protocol
├── tools/                              # Reusable maintenance scripts (docs generators and checks, dead-CSS finder, UI style comparison); see tools/README.md
├── agents/                             # Files AGENTS.md points to
│   └── UI_UX_DESIGN_GUIDELINES.md      # UI/UX design system and de-slop guidelines (mandatory for frontend work)
├── README.md                           # Project overview: motivation, tech stack, installation, features
├── LICENSE                             # Apache License, Version 2.0
├── requirements.xlsx                   # Project requirements specification
├── ai-chat-logs/                       # Logs of AI-assisted work, one folder or file per contributor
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
│   ├── extra features/                 # Written requirements and shared rules of a feature (summer_term.md, office_hours.md)
│   ├── frontend/                       # Frontend documentation
│   │   ├── page_map.md                 # All pages, URLs and access per role
│   │   └── styling.md                  # Styling conventions: tokens, shared styles, class naming, inline-style rule
│   ├── screenshots/                    # Screenshots used in the root README
│   └── testing/                        # Test guide and seed data summary
└── university-advising-system/         # Application workspace (client and server)
    ├── package.json                    # Workspace scripts (dev, build, seed) and workspaces: client, server
    ├── package-lock.json               # Workspace lock file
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
    │   ├── uploads/                    # Temporary CSV uploads, created when the server starts
    │   ├── utils/                      # Backend helpers
    │   ├── validators/                 # Request validation
    │   ├── socket.js                   # Socket.IO setup for live notifications
    │   └── server.js                   # Backend entry point
    └── testing/                        # Jest tests, TEST_MASTER.xlsx and the bug report; see testing_structure.md
```
