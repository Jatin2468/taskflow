# ⚡ TaskFlow — Project Management App

A full-stack project management web app with role-based access control (Admin/Member), built with Node.js + Express + SQLite and a vanilla JS frontend.

---

## 🚀 Features

- **Authentication** — Signup / Login with JWT tokens
- **Role-Based Access** — Admin sees all projects/users; Member sees only their projects
- **Project Management** — Create, edit, delete projects; manage team members
- **Task Management** — Create tasks, assign to members, set priority & due dates
- **Kanban Board** — Visual board view (To Do / In Progress / Done)
- **Dashboard** — Stats overview + recent tasks
- **My Tasks** — Filter tasks assigned to you

---

## 🛠️ Tech Stack

| Layer | Tech |
|-------|------|
| Backend | Node.js, Express.js |
| Database | SQLite (via sqlite3) |
| Auth | JWT + bcryptjs |
| Validation | express-validator |
| Frontend | Vanilla HTML/CSS/JS (single file) |
| Deployment | Railway |

---

## 📁 Project Structure

```
taskflow/
├── backend/
│   ├── db/
│   │   └── database.js       # SQLite schema & connection
│   ├── middleware/
│   │   └── auth.js           # JWT auth + role guards
│   ├── routes/
│   │   ├── auth.js           # /api/auth/*
│   │   ├── projects.js       # /api/projects/*
│   │   ├── tasks.js          # /api/projects/:id/tasks/*
│   │   └── dashboard.js      # /api/dashboard, /api/users
│   ├── server.js             # Entry point
│   ├── .env.example
│   └── package.json
├── frontend/
│   └── index.html            # Full SPA frontend
├── railway.toml              # Railway config
├── package.json
└── README.md
```

---

## ⚙️ Local Development

### 1. Clone the repo
```bash
git clone <your-repo-url>
cd taskflow
```

### 2. Install backend dependencies
```bash
cd backend
npm install
```

### 3. Set up environment variables
```bash
cp .env.example .env
# Edit .env and set JWT_SECRET to something secure
```

### 4. Start the server
```bash
npm start
# or for development with auto-reload:
npm run dev
```

### 5. Open the app
Visit: http://localhost:3000

---

## 🌐 Deploy to Railway

### Method 1: GitHub (Recommended)

1. **Push to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/YOUR_USERNAME/taskflow.git
   git push -u origin main
   ```

2. **Create Railway project**
   - Go to [railway.app](https://railway.app) and sign in
   - Click **New Project** → **Deploy from GitHub repo**
   - Select your `taskflow` repository

3. **Set environment variables** in Railway dashboard:
   ```
   JWT_SECRET=your_super_secret_key_minimum_32_chars
   NODE_ENV=production
   ```

4. **Deploy** — Railway auto-detects `railway.toml` and deploys!

5. **Get your URL** — Railway provides a public URL like `taskflow-production.up.railway.app`

### Method 2: Railway CLI

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login
railway login

# Initialize project
railway init

# Deploy
railway up

# Set env vars
railway variables set JWT_SECRET=your_secret_key
```

---

## 🔌 API Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/signup` | Register new user |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Get current user |

### Projects
| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| GET | `/api/projects` | List projects | Any |
| POST | `/api/projects` | Create project | Any |
| GET | `/api/projects/:id` | Project details | Member+ |
| PUT | `/api/projects/:id` | Update project | Member+ |
| DELETE | `/api/projects/:id` | Delete project | Admin |
| POST | `/api/projects/:id/members` | Add member | Admin |
| DELETE | `/api/projects/:id/members/:uid` | Remove member | Admin |

### Tasks
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/projects/:id/tasks` | List tasks |
| POST | `/api/projects/:id/tasks` | Create task |
| PUT | `/api/projects/:id/tasks/:taskId` | Update task |
| DELETE | `/api/projects/:id/tasks/:taskId` | Delete task |

### Dashboard
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard` | Stats + recent tasks |
| GET | `/api/users` | All users (Admin only) |
| GET | `/api/users/search?email=` | Search users |

---

## 🔒 Role-Based Access

| Action | Admin | Member |
|--------|-------|--------|
| See all projects | ✅ | ❌ (own only) |
| Create project | ✅ | ✅ |
| Delete project | ✅ | ❌ |
| Add/remove members | ✅ | ❌ |
| Create/edit tasks | ✅ | ✅ (in member projects) |
| View all users | ✅ | ❌ |

---

## 🏥 Health Check

GET `/api/health` — returns `{ status: "ok", timestamp: "..." }`

---

## 📝 Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | 3000 | Server port |
| `JWT_SECRET` | Yes | fallback key | Secret for signing JWTs |
| `DB_PATH` | No | `./taskflow.db` | SQLite database path |
| `NODE_ENV` | No | development | Environment |
