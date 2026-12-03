# Examly — Student Examination System

## Requirements
- Install Node.js LTS (npm is included).
- This app is intended to run on one computer/local network with the Node server running.

## Start
1. Extract the ZIP.
2. Put your question-bank workbook at `server/data/questions.xlsx` (a sample workbook is included).
3. Open the project folder in VS Code.
4. Run `npm install`.
5. Run `npm run dev`.
6. Open the Vite localhost URL printed in the terminal (usually http://localhost:5173).

Students choose their class and subject on the public landing page, then sign in or register before entering the exam.
Use the Dark/Light button in the header to change the theme; the choice is saved for future visits.

## Excel question-bank format
The first worksheet must have these exact headings:
`Class | Subject | Question | Option A | Option B | Option C | Option D | Answer | Marks`

- Class: a number from 1 to 10. Add it to every question row; the dashboard dropdown and available subjects are generated from these values.
- Answer: A, B, C, or D.
- Marks is optional; defaults to 1.
- Each row is one MCQ.
- Add/edit questions in `server/data/questions.xlsx`. Restarting is not usually required; the file is read for each API request.

## Results
Every submitted attempt is appended to `server/data/results.xlsx`, one row per exam attempt, including `Class`, `Points` earned, and `TotalPoints` available. The student dashboard shows cumulative points by subject for the selected class. User accounts are stored in `server/data/users.json`. Passwords are stored as salted scrypt hashes, not plain text.

## Mobile OTP login
Students can register with a 10-digit mobile number and then log in using **Mobile OTP**.
Without an SMS provider, the app runs in development mode and shows the generated OTP on screen.

To send real SMS messages through Twilio, set these environment variables before starting the server:

```text
TWILIO_ACCOUNT_SID=...
TWILIO_AUTH_TOKEN=...
TWILIO_FROM_NUMBER=+1...
```

## Account activity
Registration details and successful login events are also recorded in `server/data/accounts.xlsx`, in the `Registrations` and `LoginHistory` sheets. The workbook contains student ID, name, email, and timestamps; passwords and password hashes are never exported. Existing accounts are added when the server starts, but their registration timestamp is left blank if it was not previously recorded.

## Render file persistence
Render's default service filesystem is ephemeral, so changes to `accounts.xlsx`, `users.json`, and `results.xlsx` can disappear after a restart or redeploy. To keep them, attach a Persistent Disk to the web service with mount path `/var/data` and set the service environment variable `DATA_DIR=/var/data`. On first startup, files that are missing on the disk are copied from `server/data`; after that, the disk files are used and are not overwritten. The workbook filename must be `accounts.xlsx` (not `accounts.xlsz`).

## Important limitations
This is a starter app for a trusted local environment, not a production-secure public exam platform. Authentication sessions are kept in server memory and expire when the server restarts. There is no admin UI or role system; manage the question workbook directly. The timer runs in the student's browser, so it is suitable for practice/classroom use, not high-stakes exams. For public internet use or simultaneous remote students, deploy behind HTTPS and add hardened sessions, admin roles, server-enforced exam timing, backups, and database storage.
