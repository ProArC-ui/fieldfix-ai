# FieldFix AI — Autonomous Repair Assistant (`v1.0.0 BETA`)

FieldFix AI is a full-stack multi-agent machinery troubleshooting and service planning application. It pairs a **React 19 + Vite + TypeScript + Tailwind CSS v4** frontend with a **FastAPI** backend powered by the **Google Gen AI SDK** (`google-genai`).

## Key Features

- **4-Agent Sequential Pipeline (with Independent Phase Access):**
  1. **Diagnosis Agent (`lookup_faults`):** Matches equipment & symptoms (or uploaded photos) against `MACHINERY_CATALOG` or AI Engineering Fallback.
  2. **Research & Safety Agent (`get_repair_manual`):** Retrieves safety precautions, required tools, and step-by-step repair instructions.
  3. **Spare Parts Agent (`find_spare_parts`):** Lists replacement components, quantities, stock status, and estimated repair hours.
  4. **Service Plan Agent (`build_service_plan`):** Produces a prioritized execution plan and post-repair verification checklist.
  - Users can run **one phase or any combination of phases** based on their role permissions (`admin`, `technician`, `operator`, `viewer`).
- **Authentication & Password Reset:** Sign In, Create Account (with role selection), Forgot Password (6-digit reset code), Reset Password, and Guest access.
- **Guided Machine Identification:** Step-by-step conversational profiling across 10 machinery categories with nameplate/machine photo inspection.
- **Local Repair Shop Finder:** Searches real nearby machinery repair shops by **city or GPS** via OpenStreetMap Nominatim + Overpass API (with distance, phone numbers, hours, and Google Maps directions).
- **Multi-Language Support (5 Languages):** **English**, **हिन्दी (Hindi)**, **मराठी (Marathi)**, **தமிழ் (Tamil)**, and **తెలుగు (Telugu)** across UI, voice dictation, and AI responses.
- **Voice Prompting & Search:** Hands-free Web Speech API dictation in the main prompt bar, city search bar, fault catalog search, and AI Help Assistant.
- **Multi-Format Report Exports:** Download repair reports as **Markdown (`.md`)**, **PDF (`.pdf`)**, or **Excel (`.xlsx`)**.
- **In-App AI Guide Chatbot, Feedback & Notifications:** Floating bottom-right contextual help assistant with voice input, notification bell popover, and feedback submission (targeting `ratnadipchavan06@gmail.com`).
- **3D Branding & Ambient Background:** Custom 3D gear-wrench-screwdriver emblem, animated splash greeting on load/refresh, and pause-and-restart 3D exploded-view background video.

## Architecture

```text
fieldfix-ai/
├── backend/                 # FastAPI REST & SSE API (Render-ready)
│   ├── app/
│   │   ├── main.py          # FastAPI app, CORS, validation handler, routers
│   │   ├── config.py        # Environment variable configuration
│   │   ├── schemas.py       # Pydantic request/response schemas
│   │   ├── routers/
│   │   │   ├── system.py    # GET /health, GET /api/status
│   │   │   ├── auth.py      # /api/auth/* (register, login, permissions, forgot/reset password)
│   │   │   ├── feedback.py  # /api/feedback, /api/notifications/*, /api/assistant/help
│   │   │   ├── repair.py    # /api/presets, /api/stages, /api/catalog, /api/repair(/stream), /api/shops
│   │   │   └── identify.py  # /api/identify/*
│   │   ├── services/        # agent_pipeline, auth_service, feedback_service, assistant_service, machine_identifier, shop_finder
│   │   └── tools/           # machinery_tools.py (MACHINERY_CATALOG & agent tools)
│   ├── tests/               # Python unittest suite
│   └── requirements.txt
├── frontend/                # React + Vite + TypeScript + Tailwind CSS (Vercel-ready)
│   ├── public/              # favicon.svg, bg-3d.mp4
│   ├── src/
│   │   ├── api/client.ts    # Centralized REST & SSE client
│   │   ├── hooks/           # useVoiceInput.ts
│   │   ├── i18n/            # translations.ts (EN, HI, MR, TA, TE)
│   │   ├── utils/           # exportReport.ts (Markdown, PDF, Excel)
│   │   ├── components/      # BrandLogo, SplashGreeting, LoginPage, Sidebar, ChatComposer, ResultsView, HelpChatbot, FeedbackAndNotifications, LocalShopsPanel, etc.
│   │   └── __tests__/       # Vitest unit tests
│   ├── vercel.json
│   └── package.json
├── Showcase/                # FieldFix-AI.mp4 & FieldFix-Presentation.pptx
└── render.yaml              # Render blueprint for backend deployment
```

## Local Development

### 1. Backend Setup (FastAPI)

```bash
cd backend
python -m venv venv

# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# macOS / Linux:
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Edit backend/.env and set your GEMINI_API_KEY
uvicorn app.main:app --reload --host 0.0.0.0 --port 8001
```

API docs will be available at `http://localhost:8001/docs`.

### 2. Frontend Setup (React + Vite)

```bash
cd frontend
npm install
cp .env.example .env
# Ensure VITE_API_BASE_URL=http://localhost:8001 in frontend/.env
npm run dev
```

Open `http://localhost:5173` in your browser.

## Running Tests

```bash
# Backend tests (from backend/)
python -m unittest discover -s tests -v

# Frontend tests & build (from frontend/)
npm test
npm run build
```

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | — | Google Gemini API key |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Gemini model ID |
| `CORS_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins |
| `APP_ENV` | No | `development` | `development` or `production` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | No | — | Optional SMTP settings for password-reset & feedback emails |

### Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Yes | — | Base URL of the FastAPI backend (no trailing slash) |

## Public Deployment

### Backend on Render
1. Push this repository to GitHub (`.env` files are excluded by `.gitignore`).
2. In **Render**, create a **Web Service** (or **Blueprint** using `render.yaml`) with **Root Directory:** `backend`, **Build Command:** `pip install -r requirements.txt`, **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, **Health Check Path:** `/health`.
3. Add `GEMINI_API_KEY`, `GEMINI_MODEL`, `APP_ENV=production`, and `CORS_ORIGINS=https://your-vercel-app.vercel.app`.

### Frontend on Vercel
1. Import the GitHub repository in **Vercel** with **Root Directory:** `frontend`, **Framework Preset:** `Vite`, **Build Command:** `npm run build`, **Output Directory:** `dist`.
2. Add `VITE_API_BASE_URL=https://your-render-service.onrender.com` and deploy.
3. Update `CORS_ORIGINS` in Render with your live Vercel URL.
