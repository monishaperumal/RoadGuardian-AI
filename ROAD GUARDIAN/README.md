# 🛡️ Road Guardian AI
### *Your Journey. Our Intelligence. Your Safety.*

A complete, full-stack AI-powered road safety platform that helps drivers, passengers, pedestrians, and emergency responders identify road risks, prevent accidents, report hazards, and receive timely safety guidance.

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** v18 or higher
- **npm** v8 or higher

### 1. Clone / Open the Project
```bash
cd "f:\ROAD GUARDIAN"
```

### 2. Setup the Backend
```bash
cd backend

# Copy environment file and configure
copy .env.example .env

# Install dependencies
npm install

# Start the backend server (auto-seeds database on first run)
npm start
```
Backend runs at: **http://localhost:5000**

### 3. Setup the Frontend
```bash
cd ../frontend

# Install dependencies
npm install

# Start the development server
npm run dev
```
Frontend runs at: **http://localhost:5173**

---

## 🔑 Demo Accounts

| Role | Email | Password |
|------|-------|----------|
| **Demo User** | demo@roadguardian.ai | Demo@12345 |
| **Admin** | admin@roadguardian.ai | Admin@123 |
| **Responder** | responder@roadguardian.ai | Resp@12345 |

---

## 🧠 AI Configuration (Optional)

For AI-powered Guardian Intelligence and Vision Analysis, add your Gemini API key to `backend/.env`:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

Get a free key at: https://makersuite.google.com/app/apikey

**Without an API key**, the app runs in **Demo Mode** with rule-based responses clearly labelled.

---

## 📁 Project Structure

```
ROAD GUARDIAN/
├── backend/                 # Node.js Express API
│   ├── src/
│   │   ├── database/
│   │   │   ├── schema.js    # SQLite schema + initialization
│   │   │   └── seed.js      # Sample data seeder
│   │   ├── middleware/
│   │   │   └── auth.js      # JWT authentication
│   │   ├── routes/
│   │   │   ├── auth.js      # Login, register, password reset
│   │   │   ├── incidents.js # Incident CRUD + map + stats
│   │   │   ├── ai.js        # Guardian Intelligence chat
│   │   │   ├── vision.js    # Road image analysis
│   │   │   ├── users.js     # Profile, contacts, notifications
│   │   │   └── admin.js     # Admin dashboard + management
│   │   └── server.js        # Express app entry point
│   ├── .env                 # Environment variables (not committed)
│   └── .env.example         # Template
│
├── frontend/                # React + Vite + TypeScript
│   ├── src/
│   │   ├── contexts/
│   │   │   └── AuthContext.tsx   # Auth state management
│   │   ├── components/
│   │   │   ├── Sidebar.tsx       # Navigation sidebar
│   │   │   ├── DashboardLayout.tsx
│   │   │   ├── ProtectedRoute.tsx
│   │   │   └── LoadingSpinner.tsx
│   │   ├── pages/               # 16 complete pages
│   │   │   ├── LandingPage.tsx
│   │   │   ├── LoginPage.tsx
│   │   │   ├── SignupPage.tsx
│   │   │   ├── ForgotPasswordPage.tsx
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── AIChatPage.tsx
│   │   │   ├── HazardMapPage.tsx
│   │   │   ├── RoutePlannerPage.tsx
│   │   │   ├── ReportIncidentPage.tsx
│   │   │   ├── RoadAnalyzerPage.tsx
│   │   │   ├── MyReportsPage.tsx
│   │   │   ├── NotificationsPage.tsx
│   │   │   ├── ProfilePage.tsx
│   │   │   ├── CommunityPage.tsx
│   │   │   ├── SettingsPage.tsx
│   │   │   └── AdminDashboardPage.tsx
│   │   ├── lib/api.ts           # Axios API client
│   │   ├── types/index.ts       # TypeScript types
│   │   └── App.tsx              # Router + page assembly
│   └── tailwind.config.js
│
└── data/                    # Auto-created on first run
    ├── road_guardian.db     # SQLite database
    └── uploads/             # Uploaded images
```

---

## 🛠️ Technology Stack

### Frontend
| Technology | Purpose |
|-----------|---------|
| React 18 + Vite | UI framework + fast bundler |
| TypeScript | Type safety |
| Tailwind CSS v3 | Utility-first styling |
| React Router v6 | Client-side routing |
| Lucide React | Icon library |
| Recharts | Analytics charts |
| Leaflet + react-leaflet | Interactive maps (OpenStreetMap) |
| Axios | HTTP client with interceptors |
| react-hot-toast | Notification toasts |
| date-fns | Date formatting |

### Backend
| Technology | Purpose |
|-----------|---------|
| Node.js + Express | REST API server |
| better-sqlite3 | Embedded SQLite database |
| JWT (jsonwebtoken) | Authentication tokens |
| bcryptjs | Password hashing |
| multer | File upload handling |
| express-rate-limit | Rate limiting |
| express-validator | Input validation |
| Google Generative AI | Optional LLM integration |

---

## 🔌 API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/forgot-password` | Request password reset |
| POST | `/api/auth/reset-password` | Reset password with token |
| GET | `/api/auth/me` | Get current user |

### Incidents
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/incidents` | List incidents (with filters) |
| GET | `/api/incidents/map` | Map data (coords + severity) |
| GET | `/api/incidents/stats` | Aggregated statistics |
| POST | `/api/incidents` | Submit incident report |
| GET | `/api/incidents/:id` | Get incident details |
| POST | `/api/incidents/:id/upvote` | Upvote incident |

### AI (Protected)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/ai/chat` | Send message to Guardian Intelligence |
| GET | `/api/ai/conversations` | Get conversation history |
| GET | `/api/ai/conversations/:id/messages` | Get messages |
| DELETE | `/api/ai/conversations/:id` | Delete conversation |

### Vision (Protected)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/vision/analyze` | Analyze road image |

### Users (Protected)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/users/profile` | Get full profile |
| PUT | `/api/users/profile` | Update profile |
| POST | `/api/users/emergency-contacts` | Add contact |
| DELETE | `/api/users/emergency-contacts/:id` | Remove contact |
| PUT | `/api/users/preferences` | Update notification preferences |
| GET | `/api/users/notifications` | Get notifications |

### Admin (Admin Role Required)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/admin/dashboard` | Stats + recent data |
| GET | `/api/admin/incidents` | All incidents with filters |
| PUT | `/api/admin/incidents/:id/status` | Update incident status |
| GET | `/api/admin/users` | List all users |
| PUT | `/api/admin/users/:id/role` | Change user role |
| GET | `/api/admin/analytics` | Trend analytics |

---

## 🗃️ Database Schema

The SQLite database (`data/road_guardian.db`) contains:
- `users` — Accounts with roles (user/responder/admin)
- `emergency_contacts` — Per-user emergency contacts
- `user_preferences` — Notification and privacy settings
- `saved_routes` — Bookmarked routes
- `incidents` — Reported hazards with geo-coordinates
- `incident_status_history` — Audit trail for status changes
- `ai_conversations` — Chat session records
- `ai_messages` — Individual chat messages
- `notifications` — In-app notification queue
- `admin_audit_logs` — Admin action audit trail
- `password_reset_tokens` — Secure password reset tokens

---

## 🔒 Security Features

- ✅ Passwords hashed with **bcrypt** (12 salt rounds)
- ✅ JWT tokens with configurable expiry
- ✅ Rate limiting on auth and API endpoints
- ✅ Input validation on all routes (express-validator)
- ✅ Role-based access control (user / responder / admin)
- ✅ File upload restrictions (type + size)
- ✅ CORS configured for frontend origin only
- ✅ No credentials in source code (environment variables)

---

## ⚠️ Important Disclaimers

- **Emergency Services**: Road Guardian AI **cannot** contact emergency services. Always call **911** in life-threatening situations.
- **AI Accuracy**: AI responses are informational. Do not rely solely on AI for safety-critical decisions.
- **Community Reports**: Unverified community reports are labelled as such and may not reflect actual road conditions.
- **Route Safety**: Safety scores are estimates based on available data and should not replace driver judgment.

---

## 📝 Environment Variables

```env
# backend/.env

PORT=5000                              # API server port
FRONTEND_URL=http://localhost:5173     # CORS allowed origin
JWT_SECRET=your_secret_here            # Min 32 chars, change in production!
JWT_EXPIRES_IN=7d                      # Token expiry

# Optional — enables AI-powered features
GEMINI_API_KEY=                        # Google Gemini API key
OPENWEATHER_API_KEY=                   # For weather-based hazard insights
```

---

*Detect the danger. Understand the risk. Guide the journey. Protect lives.*
