# InfinitPic v2 — Visual Discovery Platform

A Pinterest/Behance-inspired AI-generated quote card platform with a fully redesigned UI.

## What it does

- Fetches beautiful photography from **Unsplash** as backgrounds
- Generates quote text using **Google Gemini AI** (gemini-3.5-flash)
- Displays cards in a **masonry Pinterest-style grid**
- Users can **save cards** to their personal Cloudinary collection
- Cards can be **downloaded / shared** via a Canvas-generated image
- **Firebase Authentication** (Google Sign-In + Email/Password)

---

## Project Structure

```
infinitpic/
├── index.html          ← Main feed page (masonry grid, hero, categories)
├── login.html          ← Sign in page (split-panel design)
├── signup.html         ← Create account page
├── profile.html        ← User profile + Saved Posts tab
├── firebase.js         ← Firebase config (shared by all pages)
├── .gitignore
├── README.md
└── server/
    ├── server.js       ← Express backend (API routes)
    ├── package.json
    └── .env            ← All secret keys go here
```

---

## Quick Start

### 1. Install dependencies

```bash
cd server
npm install
```

### 2. Configure environment variables

Edit `server/.env` — all keys are already pre-filled from the original project.  
Replace with your own if needed.

### 3. Run the server

```bash
# Development (auto-restart on changes)
npm run dev

# Production
npm start
```

### 4. Open in browser

```
http://localhost:3000
```

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Server health check |
| POST | `/api/auth/signup` | Register with email/password |
| POST | `/api/auth/login` | Login with email/password |
| POST | `/api/auth/google` | Google OAuth login |
| GET | `/api/auth/me` | Get current user (JWT required) |
| GET | `/api/unsplash-images?category=&count=` | Fetch background images |
| POST | `/api/generate-quote` | Generate AI quote via Gemini |
| POST | `/api/cloudinary/upload` | Save card image to Cloudinary |
| GET | `/api/cloudinary/saved/:userId` | Get all saved images |
| DELETE | `/api/cloudinary/unsave` | Delete a saved image |

---

## Bug Fixes in v2

| # | Bug | Fix |
|---|-----|-----|
| 1 | `gemini-1.5-flash` model no longer available | Changed to `gemini-3.5-flash` |
| 2 | Sidebar bleeds on mobile (`padding-left: 256px` hardcoded) | Sidebar uses CSS transform on mobile; main has `margin-left: 0` |
| 3 | Saved grid had hardcoded `padding-left: 256px` | Removed; uses responsive columns |
| 4 | No mobile sidebar toggle | Added hamburger + overlay |
| 5 | No skeleton loading states | Added shimmer skeleton cards |
| 6 | Profile page had no Saved Posts | Added full Saved tab with masonry grid |
| 7 | No password strength indicator | Added animated strength bar on signup |
| 8 | Auth errors showed raw Firebase codes | Human-friendly error messages on both pages |
| 9 | Cards had no lightbox | Full lightbox modal with save/share |
| 10 | No search functionality | Live client-side search across quote/author/category |

---

## Design System

| Token | Value |
|-------|-------|
| Font body | Outfit (Google Fonts) |
| Font display | Cormorant Garamond |
| Accent gold | `#c8a96e` |
| Background | `#fafaf8` |
| Surface | `#ffffff` |
| Border | `#ebebeb` |
| Radius card | `20px` |

---

## Requirements

- Node.js ≥ 18
- MongoDB Atlas account
- Firebase project (Authentication enabled)
- Google Gemini API key
- Unsplash developer account
- Cloudinary account
