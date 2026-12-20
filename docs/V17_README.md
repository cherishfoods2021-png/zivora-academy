# Zivora Academy V17 — AI Tutor backend starter

## What this package contains
- `zivora_dashboard_v17.html`: updated dashboard with per-child tutor conversations, secure API endpoint settings and learner feedback buttons.
- `backend/`: Node.js/Express server that calls the OpenAI Responses API. The API key stays server-side.
- Learner feedback (`Helpful` / `Explain another way`) is saved in that browser and included as lightweight context in later tutor requests.

## Requirements
- Node.js 20 or later
- An OpenAI API key with API billing enabled
- A secure HTTPS host for production

## Run locally
1. Open a terminal in the `backend` folder.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Put your API key in `.env` as `OPENAI_API_KEY`. Never paste it into the HTML file or share it in chat.
5. Set `ALLOWED_ORIGINS` to the exact origin serving the dashboard. For local testing, serve the dashboard from a local web server on the allowed origin (do not rely on opening the HTML as `file://`).
6. Run `npm start`.
7. Visit `http://localhost:3000/api/health`. It should report `ok: true` and `aiConfigured: true`.
8. In the dashboard's AI Tutor connection settings, choose Live backend and set endpoint to `http://localhost:3000/api/tutor` (or your deployed HTTPS endpoint).

## API contract
`POST /api/tutor`
```json
{
  "message": "Can you explain fractions?",
  "context": {
    "student": {"name": "Learner", "age": 9},
    "subject": "Mathematics",
    "preferences": {},
    "assessmentEvidence": [],
    "previousTutorSessions": [],
    "learnerFeedback": []
  },
  "history": [{"role": "user", "text": "..."}, {"role": "assistant", "text": "..."}]
}
```
Successful response:
```json
{"reply": "A friendly guided tutor response"}
```

## Important safeguards and limitations
- The included backend is a starter, not a production-ready school platform. Before enrolling other families, add authentication, per-student authorization, secure database storage, consent/retention controls, monitoring and stronger abuse prevention.
- The dashboard currently stores its conversations and feedback in the browser's local storage. They do not sync across devices and can be lost if browser data is cleared.
- Do not put real children's full names or sensitive details in test data. Use first names or pseudonyms.
- The tutor's recommendations are contextual suggestions, not formal assessments or diagnoses.
- Keep `.env` private and out of source control.
- API usage may incur charges. Set spending limits/alerts in the API account and monitor usage.


## V17 addition
The dashboard now includes a learner-specific skill mastery map, progress stages, evidence notes, review dates and rule-based next-step suggestions. Records remain in browser local storage.
