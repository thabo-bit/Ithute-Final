# Ithuteng Extra Lessons LMS — Java Spring Boot Backend

REST API for Ithuteng Extra Lessons (`Lawley 2, South Africa`) built with **Java 21**, **Spring Boot 3.4**, **PostgreSQL**, **Google Gemini AI**, and **Supabase Storage**.

## 1. Prerequisites

- **Java 21+** and **Maven 3.9+**
- **PostgreSQL 14+** (create database `ithuteng_lms`)
- **Supabase Project** with Storage buckets `materials` and `videos` (set to Public if `SUPABASE_PUBLIC_BUCKETS=true`, or keep Private and let the backend stream files securely via `/api/materials/file/**` and `/api/videos/file/**`)
- **Google Gemini API Key** (`GEMINI_API_KEY`) for AI assessment drafting, learner/cohort insights, and CAPS tutor

## 2. Environment Variables

Set the variables listed in `backend/.env.example`:

- `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`
- `GEMINI_API_KEY` (never paste the literal key inside `${...}` in `application.yml`; put it in your environment variable `GEMINI_API_KEY`)
- `SUPABASE_URL` (e.g. `https://your-project-ref.supabase.co`)
- `SUPABASE_SERVICE_KEY` (Supabase `service_role` or storage-enabled key, server-side only)
- `SUPABASE_MATERIALS_BUCKET=materials`
- `SUPABASE_VIDEOS_BUCKET=videos`
- `CORS_ORIGIN=http://localhost:3000`

## 3. Run Locally

```bash
cd backend
mvn spring-boot:run
```

The backend runs on `http://localhost:8080` and matches the Vite dev proxy (`/api -> http://localhost:8080`).

## 4. Supabase Storage Endpoints

- `POST /api/materials/upload` — uploads PDFs and images (for Lessons & Chat attachments) directly to Supabase Storage (`materials` bucket)
- `POST /api/videos/upload` — uploads MP4/WebM/MOV/OGG lesson videos directly to Supabase Storage (`videos` bucket)
- `GET /api/videos/storage-status` — checks whether `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` are configured
- `GET /api/materials/file/{path}` & `GET /api/videos/file/{path}` — authenticated proxy streaming from Supabase Storage when private buckets are used
