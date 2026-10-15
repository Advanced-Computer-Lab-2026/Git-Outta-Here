# Project File Structure

This document provides a visual representation of the project's file organization.

```text
.
├── docs/                       # Project documentation
│   └── file_structure/          # File structure documentation
│       └── structure.md        # This file
├── university-advising-system/ # Main application root
│   ├── AI_RULES.md             # Project AI guidelines
│   ├── client/                 # Frontend application (React)
│   │   ├── public/             # Static assets
│   │   └── src/                # Application source code
│   │       ├── assets/         # Images and icons
│   │       ├── components/     # Reusable UI components
│   │       │   ├── administrator/ # Admin-specific components
│   │       │   ├── advisor/       # Advisor-specific components
│   │       │   ├── auth/          # Authentication components
│   │       │   ├── common/        # Shared global components
│   │       │   ├── coordinator/  # Coordinator-specific components
│   │       │   ├── extraHours/    # Extra hours and payment components
│   │       │   ├── graduation/    # Graduation tracking components
│   │       │   ├── schedule/      # Scheduling and swap components
│   │       │   └── student/       # Student-specific components
│   │       ├── context/       # React Context for state management
│   │       ├── hooks/           # Custom React hooks
│   │       ├── pages/           # Page-level components (Route views)
│   │       │   ├── administrator/
│   │       │   ├── advisor/
│   │       │   ├── auth/
│   │       │   ├── coordinator/
│   │       │   └── student/
│   │       ├── routes/         # Routing configuration and guards
│   │       ├── services/        # API service layers
│   │       ├── utils/           # Helper functions and validators
│   │       ├── App.jsx        # Main Application component
│   │       └── main.jsx        # React entry point
│   ├── server/                 # Backend application (Node.js/Express)
│   │   ├── config/             # Database and environment configuration
│   │   ├── controllers/         # Request handlers (Business logic)
│   │   ├── middleware/          # Express middleware (Auth, Roles, Errors)
│   │   ├── models/              # MongoDB Mongoose schemas
│   │   ├── routes/              # API endpoint definitions
│   │   ├── services/           # Core business logic services
│   │   ├── seed/                # Database seeding scripts and data
│   │   ├── utils/               # Backend utility functions
│   │   ├── validators/         # Request validation logic
│   │   └── server.js            # Entry point for the backend server
│   ├── package-lock.json           # Root dependencies lock file
│   ├── package.json                # Root package configuration
│   └── README.md                   # Project overview
├── README.md                   # Project overview
└── requirements.xlsx           # Project requirements specification
```
