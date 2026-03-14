# Examiner AI Platform

A dependency-light MVP for faster descriptive-answer grading with a teacher admin panel and student portal.

## Run

```powershell
node server.js
```

Then open [http://localhost:3000](http://localhost:3000).

## Demo accounts

- Teacher: `teacher@examiner.ai` / `demo123`
- Student 1: `aarav@student.ai` / `demo123`
- Student 2: `riya@student.ai` / `demo123`

## Deploy To Vercel

1. Push this project to GitHub.
2. Import the repo into [Vercel](https://vercel.com/new).
3. Keep the default settings. This project now includes:
   - `public/` for the frontend
   - `api/[...path].mjs` for the backend API
   - `vercel.json` for function settings
4. Add this environment variable in Vercel:
   - `SESSION_SECRET`
5. Deploy.

### Important demo note

The Vercel deployment uses a temporary writable file in `/tmp` for demo data persistence. That means:

- the app is deployable now
- demo data can reset after cold starts, scaling events, or redeploys
- this is fine for client demos, but not for production persistence

For production, the next step is to move assignments, submissions, and users from local JSON into a real database or a Vercel-backed storage service.

## What is included

- Teacher login and admin workspace
- Assignment creation with question, manual answer, rubric, and deadline
- Student submission portal
- Automatic claim-based grading
- Correction ideas and feedback for students
- Teacher review queue and manual score override
- Local JSON persistence with seeded demo data

## Notes

- `data/store.json` is reset-friendly; the server repopulates seeded demo data if the file is empty or invalid
- Backend API and storage logic live in `server.js`
- The grading engine lives in `lib/grader.js`
- Frontend files are in `public/`
- Vercel API entrypoint lives in `api/[...path].mjs`
