# Gist — Discussion Forum

Talk your talk. Explore internet culture and ideas.

A community discussion platform in the spirit of classic link-and-text forums: communities (`g/...`), threaded replies, voting, subscriptions and moderation reports — with a clean violet-accented look.

## Running

Requires Node.js 22.5+ (uses the built-in `node:sqlite` module — no native dependencies).

```
npm install
npm start
```

Then open http://localhost:3000. On first run the SQLite database is created and seeded automatically with 31 communities and sample discussions.

**Demo account:** `demo` / `gist1234` (all seeded users share this password).

## Features

- **Feed** with Recent and Top sorting (past 24h / 72h / 1 week / 1 month / 1 year / all time) and pagination
- **31 communities** across 13 categories, with join/leave membership
- **Discussions**: text and/or link posts, threaded (nested) replies
- **Voting** on posts and replies (toggleable up/down, live score updates)
- **Subscriptions**: follow any discussion; authors auto-follow their own posts
- **Notifications** with an unread badge in the header
- **Search** across titles and bodies, plus a categorized Explore page
- **Profiles** (`/u/username`) showing discussions and replies
- **Settings**: edit your about text, change password
- **Reports** to moderators on posts and replies
- **Auth**: register/login with scrypt-hashed passwords and DB-backed sessions

## Stack

- Node.js + Express 4
- EJS server-rendered views
- SQLite via `node:sqlite` (data lives in `data/gist.db`)
- No client framework — one small vanilla JS file for voting

## Layout

```
server.js        Express app and all routes
src/db.js        Database connection, schema, query helpers
src/auth.js      Password hashing, sessions, middleware
src/seed.js      First-run seed data (also runnable: npm run seed)
views/           EJS templates (+ views/partials/)
public/          style.css, app.js
data/            SQLite database (generated)
```
