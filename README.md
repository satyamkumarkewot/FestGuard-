# 🚨 FestGuard – Smart College Fest Crisis Manager

### An Intelligent Festival Management & Crisis Resolution Platform

FestGuard is a full-stack web application designed to help college festival organizers manage events, budgets, volunteers, resources, and unexpected emergencies through intelligent monitoring and automated recommendations.

Built for **Problem 3 – The Crisis Manager**, FestGuard helps organizers make informed decisions, identify potential conflicts, and generate alternative solutions to keep festival operations running smoothly.

## 🌐 Live Demo

🚀 **Live Application:** https://festguard-3.onrender.com

Explore FestGuard's festival management dashboard, crisis detection system, budget monitoring, volunteer management, and AI-powered recommendations.

---

## 🎯 Problem Statement

Managing a large college festival involves multiple events, venues, volunteers, financial resources, and operational challenges.

Unexpected situations such as venue closures, budget reductions, volunteer shortages, and resource conflicts can disrupt the entire festival.

FestGuard aims to simplify these challenges through a centralized crisis management platform that monitors festival operations and recommends practical solutions.

---

## ✨ Key Features

### 1. Admin Dashboard
- Total budget and expense monitoring.
- Remaining budget and utilization percentage.
- Event and volunteer statistics.
- Active crisis alerts.
- Interactive charts and analytics.

### 2. Budget & Expense Management
- Track planned and actual expenses.
- Add, update, and delete expenses.
- Monitor budget utilization.
- Identify budget overruns.
- Automatically calculate remaining funds.

### 3. Event Management
- Manage Technical, Cultural, and Sports events.
- Create, update, and delete events.
- Assign volunteers and resources.
- Monitor event budgets.
- Identify scheduling conflicts.

### 4. Volunteer Management
- Manage volunteer information.
- Monitor volunteer availability.
- Track assigned working hours.
- Detect overlapping shifts.
- Identify volunteer shortages.

### 5. Resource Management
- Maintain shared festival inventory.
- Track resource availability.
- Detect double bookings.
- Identify resource shortages.
- Monitor maintenance conflicts.

### 6. Crisis Detection Center

Automatically identifies operational issues such as:
- Budget overruns.
- Low remaining budget.
- Volunteer shortages.
- Double-booked volunteers.
- Resource conflicts.
- Venue scheduling conflicts.

**Crisis Severity Levels:**
- 🔴 Critical
- 🟡 Warning
- 🔵 Informational

### 7. AI-Powered Recommendations
- Google Gemini AI integration (optional).
- Intelligent crisis mitigation suggestions.
- Alternative resolution recommendations.
- Built-in deterministic Rule Engine fallback.
- Explanations for recommended actions.

### 8. Reports & Analytics
- Budget utilization reports.
- Event expenditure reports.
- Volunteer allocation reports.
- Resource utilization reports.
- Crisis history.
- CSV export and print functionality.

### 9. Festival Settings
- Configure festival information.
- Set budget limits.
- Configure alert thresholds.
- Manage operational settings.

---

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React 18, Vite |
| Styling | Tailwind CSS v4 |
| Routing | React Router v6 |
| Charts | Recharts |
| Icons | Lucide React |
| Backend | Node.js, Express.js |
| Database | MongoDB |
| ODM | Mongoose |
| Authentication | JWT, bcryptjs |
| API Communication | Axios |
| AI Integration | Google Gemini API |

---

## 🏗️ System Architecture

FestGuard follows a full-stack architecture:

1. **Frontend:** Provides the user interface and dashboard.
2. **Backend:** Handles business logic and REST API requests.
3. **Database:** Stores users, events, expenses, volunteers, resources, and alerts.
4. **Crisis Engine:** Detects operational problems using predefined rules.
5. **AI Advisor:** Generates recommendations using Gemini AI when configured, with a Rule Engine fallback.

---

## 🚀 Getting Started

### Prerequisites

Make sure you have installed:

- Node.js v18 or above.
- npm.
- MongoDB Community Server.
- Git.

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd Crisis-Manager
```

### 2. Install Dependencies

```bash
npm run install:all
```

### 3. Configure Environment Variables

Create a `.env` file inside the `backend` directory.

Add the following configuration:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/festguard
JWT_SECRET=replace_with_a_secure_random_secret
CLIENT_ORIGIN=http://localhost:5173

GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
```

**Note:** Never upload your actual `.env` file or API keys to GitHub.

### 4. Seed Demo Data

```bash
npm run seed
```

This command initializes the database with the demo dataset configured in the project.

### 5. Start the Backend

Open a terminal and run:

```bash
npm run dev:backend
```

Backend URL:

`http://localhost:5000`

### 6. Start the Frontend

Open another terminal and run:

```bash
npm run dev:frontend
```

Frontend URL:

`http://localhost:5173`

Open the frontend URL in your browser to access FestGuard.

---

## 🤖 Google Gemini AI Integration

FestGuard supports optional Google Gemini AI integration for generating intelligent crisis resolution recommendations.

To enable it:

1. Obtain an API key from Google AI Studio.
2. Add the key to `backend/.env`.
3. Configure `GEMINI_MODEL`.
4. Restart the backend server.

If the Gemini API is not configured, FestGuard can use its built-in Rule Engine fallback.

**Google AI Studio:** https://aistudio.google.com/

---

## 📡 REST API Overview

| Module | Endpoints |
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
- Environment variables for sensitive configuration.
- Git-ignored secret files.

---

## 🎯 Hackathon Challenge Alignment

FestGuard is designed around the challenges of **Problem 3 – The Crisis Manager**.

The platform focuses on:

- Festival budget monitoring.
- Event and venue management.
- Volunteer allocation.
- Resource availability.
- Crisis identification.
- Alternative resolution planning.
- Decision explanations.

**Important:** The final challenge scenario must be validated against the official hackathon constraints, including attendee count, event count, volunteer count, venue capacity, venue closures, and budget reductions.

---

## 🔮 Future Enhancements

- Advanced automated event rescheduling.
- Dynamic venue reassignment.
- Real-time notification system.
- Improved optimization algorithms.
- Advanced crisis simulation.
- Detailed decision audit trail.

---

## 👥 Team Members

Developed as a collaborative hackathon project.

- **Team Name:** Satyam Kumar Kewot And Prince Yadav
- **Project:** FestGuard
- **Challenge:** Problem 3 – The Crisis Manager

---

## 📄 License

This project is developed for educational and hackathon purposes.

---

### 🚀 FestGuard – Plan Smart. Manage Better. Stay Prepared.
