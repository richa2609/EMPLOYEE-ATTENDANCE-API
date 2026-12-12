# Employee Attendance API

A REST API for faculty authentication and employee attendance tracking. Built with **Express**, **MongoDB/Mongoose**, **JWT**, and **bcrypt**.

## Features

- Faculty registration and login
- Password hashing with bcrypt
- JWT-protected attendance endpoints
- Create or update an employee's attendance for a date
- Retrieve today's attendance or filter records by date and employee ID
- Attendance statuses: `Present`, `Absent`, and `Leave`

## Requirements

- Node.js 18 or newer and npm
- MongoDB, running locally or available through a connection URI

## Getting started (backend only)

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Create your local configuration from the template:

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   ```

   Open `.env` and set `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, and `PORT`. If a local `.env` already exists, preserve its secret:

   ```env
   MONGO_URI=mongodb://127.0.0.1:27017/employee_attendance
   JWT_SECRET=<paste the generated random secret here>
   JWT_EXPIRES_IN=1d
   PORT=5000
   ```

   You can generate a random secret with:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

   Keep `.env` private. Use the generated value for `JWT_SECRET` and do not commit real credentials.

3. Start MongoDB, then run the API:

   ```powershell
   npm start
   ```

   For development with automatic restarts:

   ```powershell
   npm run dev
   ```

The API listens at `http://localhost:5000` by default. Set `PORT` to use another port.
There is no frontend; use an API client such as Postman, or PowerShell's `Invoke-RestMethod`, to call the endpoints below.

## API reference

All request and response bodies use JSON. Protected routes require a valid JWT in the `Authorization` header.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/` | Public | Check that the API is running and see database connection state |
| `POST` | `/api/auth/register` | Public | Register a faculty account |
| `POST` | `/api/auth/login` | Public | Log in and receive a JWT |
| `POST` | `/api/attendance` | JWT | Create or update an attendance record |
| `GET` | `/api/attendance/today` | JWT | Get attendance records for today |
| `GET` | `/api/attendance` | JWT | List records, optionally filtered by date and employee ID |

### Authentication

Register a faculty account:

```http
POST /api/auth/register
Content-Type: application/json
```

```json
{
  "name": "Dr. Sharma",
  "email": "sharma@example.com",
  "password": "secret123"
}
```

Passwords must contain at least 6 characters. On success, the API returns the new faculty's `id`, `name`, and `email` (never the password).

Log in with the same email and password:

```http
POST /api/auth/login
Content-Type: application/json
```

```json
{
  "email": "sharma@example.com",
  "password": "secret123"
}
```

Copy the returned `token` and send it with protected requests:

```http
Authorization: Bearer <token>
```

Tokens expire after `1d` by default. Set `JWT_EXPIRES_IN` to change the duration.

### Mark or update attendance

```http
POST /api/attendance
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "employeeId": "EMP001",
  "employeeName": "Richa Chouhan",
  "status": "Present",
  "date": "2026-12-12"
}
```

`employeeId` and `employeeName` are required. `status` can be `Present`, `Absent`, or `Leave` and defaults to `Present`. `date` is optional and defaults to today; when supplied, use `YYYY-MM-DD`. Submitting the same employee ID and date again updates that record.

### Get attendance

Get today's records:

```http
GET /api/attendance/today
Authorization: Bearer <token>
```

List records, with optional filters:

```http
GET /api/attendance?date=2026-12-12&employeeId=EMP001
Authorization: Bearer <token>
```

Both `date` and `employeeId` are optional. The list response includes a `count` and a `records` array, sorted newest date first. Invalid or impossible dates return `400`. Date-only values are interpreted in UTC.

## Error responses

Errors are returned as JSON with a `message` field. Common status codes include:

| Status | Meaning |
|---|---|
| `400` | Missing or invalid request data |
| `401` | Missing, invalid, or expired JWT; or invalid login credentials |
| `404` | Route not found |
| `409` | Faculty email is already registered or a uniqueness conflict occurred |

## Project structure

```text
├── middleware/
│   └── auth.js          # JWT authentication middleware
├── models/
│   ├── Attendance.js    # Attendance schema and unique employee/date index
│   └── Faculty.js       # Faculty schema and password hashing
├── server.js            # Routes and server startup
├── .env.example         # Safe configuration template
└── .env                 # Local configuration (create from the template)
```
