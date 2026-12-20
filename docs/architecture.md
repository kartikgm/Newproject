# System Architecture

## Application Stack
- **Frontend**: React 19, Vite, Bootstrap 5, React Router v7, Axios, Context API.
- **Backend**: Python, Flask, Flask-SQLAlchemy, Flask-Migrate, Flask-CORS, PyMySQL, PyJWT, Gunicorn.
- **Database**: MySQL 8 (`smart_food_court_db`).

## Multi-Portal Auth Isolation Flow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant FE as React Portal (/admin/login)
    participant API as Flask (/api/auth/admin/login)
    participant DB as MySQL (users)

    U->>FE: Enter CUSTOMER credentials on Admin Login
    FE->>API: POST /api/auth/admin/login
    API->>DB: Lookup user by email & verify password hash
    DB-->>API: User found with role=CUSTOMER
    API->>API: Check user.role == ADMIN (Mismatch!)
    API->>DB: Insert AUTH_PORTAL_CROSS_ACCESS_BLOCKED into audit_logs
    API-->>FE: HTTP 403 PORTAL_ACCESS_DENIED
    FE-->>U: Show error banner (no redirect, no token stored)
```
