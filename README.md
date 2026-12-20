<div align="center">

# 🚨 FestGuard
### Smart College Fest Crisis Manager

**Plan Smart. Manage Better. Stay Prepared.**

An Intelligent Festival Management & Crisis Resolution Platform.

[![Live Demo](https://img.shields.io/badge/🚀_Live_Demo-Visit_FestGuard-success?style=for-the-badge)](https://festguard-3.onrender.com)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)

</div>

---

## 🌐 Live Application

### 🚀 [Click Here to Explore FestGuard](https://festguard-3.onrender.com)

FestGuard is a full-stack intelligent festival management platform designed to help organizers monitor operations, manage resources, detect crises, and make smarter decisions.

---

## 🎯 About The Project

Managing a large college festival is challenging. Organizers must coordinate events, venues, volunteers, budgets, and resources while handling unexpected situations.

**FestGuard** provides a centralized platform that helps organizers:

- Monitor festival budgets and expenses.
- Manage events and venue assignments.
- Track volunteer availability.
- Monitor shared resources.
- Detect operational conflicts.
- Generate intelligent crisis resolution recommendations.

Built for **Problem 3 – The Crisis Manager**.

---

## ✨ Key Features

| Feature | Description |
|---|---|
| 📊 Admin Dashboard | Real-time festival overview and analytics |
| 💰 Budget Management | Track expenses, remaining funds and budget overruns |
| 🎪 Event Management | Organize Technical, Cultural and Sports events |
| 👥 Volunteer Management | Track availability, assignments and working hours |
| 🏢 Resource Management | Monitor inventory and resource allocation |
| 🚨 Crisis Detection | Identify operational problems automatically |
| 🤖 AI Recommendations | Gemini AI-powered crisis resolution suggestions |
| 📈 Reports & Analytics | Generate reports and export data |
| ⚙️ Festival Settings | Configure budget limits and alert thresholds |

---

## 🚨 Intelligent Crisis Detection

FestGuard identifies potential operational problems, including:

- Budget overruns.
- Low remaining budget.
- Volunteer shortages.
- Double-booked volunteers.
- Resource conflicts.
- Venue scheduling conflicts.

### Crisis Severity Levels

🔴 **Critical** – Requires immediate attention.

🟡 **Warning** – Potential operational problem.

🔵 **Informational** – General updates and notifications.

---

## 🤖 AI-Powered Crisis Resolution

FestGuard integrates Google Gemini AI to provide intelligent recommendations for resolving festival emergencies.

**Key capabilities:**
- Alternative venue recommendations.
- Volunteer reallocation suggestions.
- Budget optimization suggestions.
- Resource conflict resolution.
- Explanation of recommended actions.

A built-in deterministic Rule Engine provides fallback recommendations when Gemini AI is unavailable.

---

## 🛠️ Technology Stack

### Frontend
- React 18
- Vite
- Tailwind CSS v4
- React Router v6
- Recharts
- Lucide React
- Axios

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose

### Authentication & AI
- JWT
- bcryptjs
- Google Gemini API

---

## 🏗️ System Architecture

```text
             FESTGUARD PLATFORM
                     |
          +----------+----------+
          |                     |
       FRONTEND              BACKEND
       React + Vite          Node.js
          |                  Express
          |                     |
          +----------+----------+
                     |
                  MongoDB
                     |
          +----------+----------+
          |                     |
      Crisis Engine         AI Advisor
      Rule Detection        Gemini AI
          |                     |
          +----------+----------+
                     |
             Smart Recommendations
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js v18+
- npm
- MongoDB Community Server
- Git

### 1. Clone Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd Crisis-Manager
```

### 2. Install Dependencies

```bash
npm run install:all
```

### 3. Environment Configuration

Create a `.env` file inside the `backend` directory.

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/festguard
JWT_SECRET=replace_with_a_secure_random_secret
CLIENT_ORIGIN=http://localhost:5173

GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
```

**Important:** Never upload your actual `.env` file or API keys to GitHub.

### 4. Seed Demo Data

```bash
npm run seed
```

### 5. Start Backend

```bash
npm run dev:backend
```

Backend: `http://localhost:5000`

### 6. Start Frontend

Open another terminal:

```bash
npm run dev:frontend
```

Frontend: `http://localhost:5173`

---

## 📡 REST API Overview

| Module | Endpoint |
|---|---|
| Authentication | `/api/auth` |
| Dashboard | `/api/dashboard/summary` |
| Expenses | `/api/expenses` |
| Events | `/api/events` |
| Volunteers | `/api/volunteers` |
| Resources | `/api/resources` |
| Crisis Alerts | `/api/alerts` |
| Recommendations | `/api/recommendations` |
| Reports | `/api/reports/overview` |
| Settings | `/api/settings` |

---

## 🔐 Security

- JWT-based authentication.
- Password hashing using bcryptjs.
- Protected API routes.
- Environment-based configuration.
- Sensitive credentials excluded from Git.

---

## 🎯 Hackathon Challenge

**Problem 3 – The Crisis Manager**

FestGuard is designed to help organizers keep a college festival operational even when unexpected situations occur.

The platform focuses on:
- Festival continuity.
- Budget optimization.
- Volunteer allocation.
- Venue and resource management.
- Automated crisis detection.
- Alternative resolution planning.

---

## 🔮 Future Enhancements

- Automated event rescheduling.
- Dynamic venue reassignment.
- Real-time notifications.
- Advanced optimization algorithms.
- Crisis simulation.
- Detailed decision audit trail.

---

## 👨‍💻 Team

<div align="center">

### 🚀 FESTGUARD TEAM

**Building Smarter Solutions Together**

</div>

| Name | Designation |
|---|---|
| **Satyam Kumar Kewot** | Team Leader & Full Stack Developer |
| **Prince Yadav** | Team Member & Developer |

---

## 📄 License

Developed for educational and hackathon purposes.

---

<div align="center">

### 🚨 FESTGUARD

**Plan Smart. Manage Better. Stay Prepared.**

🌐 [Live Demo](https://festguard-3.onrender.com)

**Made with ❤️ by FestGuard Team**

</div>
