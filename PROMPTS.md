# FestGuard – AI Usage Log & Development Documentation

**Project:** FestGuard – Smart College Fest Crisis Manager  
**Hackathon:** Klymb Vibe Code Hackathon  
**Problem Statement:** Problem 3 – The Crisis Manager  
**Team Members:** Satyam Kumar Kewot & Prince Yadav  
**Project Type:** Full-Stack Web Application

---

# 1. Project Overview

FestGuard is a smart college festival crisis management platform designed to help organizers manage large-scale festival operations and respond to unexpected disruptions.

The platform manages:

- Events and schedules
- Venue allocation and capacity
- Volunteer assignments and shifts
- Festival budgets and expenses
- Crisis detection and management
- Alternative venue recommendations
- Automatic event rescheduling

The primary objective is to minimize operational disruptions and keep as many festival activities running as possible during unexpected situations.

# 2. Problem Statement Selection

Our team selected **Problem 3 – The Crisis Manager** after discussing the available hackathon challenges.

We chose this problem because managing a large college festival involves multiple interconnected resources. Unexpected venue closures, volunteer shortages, scheduling conflicts, and budget reductions can significantly affect festival operations.

Our goal was to build a centralized solution that helps organizers make informed decisions and manage crises efficiently.

# 3. Festival Scenario

FestGuard is designed around the following fictional festival scenario:

| Resource | Requirement |
|---|---:|
| Total Attendees | 5,000 |
| Volunteers | 50 |
| Venues | 10 |
| Events | 30 |
| Remaining Budget | ₹5,00,000 |
| Event Categories | Technical, Cultural, Sports |

# 4. Team Members & Responsibilities

### Satyam Kumar Kewot – Backend Developer

Responsibilities:

- Backend architecture and development.
- REST API development and integration.
- MongoDB database connectivity.
- Event and venue management logic.
- Volunteer and budget management.
- Crisis management and scheduling logic.
- Backend validation and error handling.
- Frontend-backend API integration.

### Prince Yadav – Frontend Developer

Responsibilities:

- Frontend architecture and development.
- Dashboard and user interface design.
- Reusable React components.
- Responsive layouts.
- Frontend functionality and user interactions.
- User experience improvements.

### Team Collaboration

Both members collaborated on problem selection, project planning, feature discussions, testing, and overall development.

# 5. AI Tools & Development Assistance

AI tools were used as development assistants throughout the project.

The assistance focused on:

- Project planning and architecture.
- Feature implementation guidance.
- Backend and frontend development.
- Problem-solving and debugging.
- Testing strategies.
- Code improvement.
- Deployment troubleshooting.

AI-generated suggestions were reviewed and adapted according to the project's requirements.

**Note:** The prompts below document the major development requirements and representative prompts used during development. They are organized by task rather than presented as a verbatim export of every AI conversation.

# 6. AI-Assisted Development Prompts

## Prompt 1: Project Planning and Architecture

Act as a senior full-stack developer. Help design a complete architecture for FestGuard, a smart college festival crisis management platform.

The system should manage events, venues, volunteers, budgets, schedules, and unexpected disruptions.

Create a scalable project structure with separate frontend and backend components.

## Prompt 2: Dashboard Development

Develop a modern and responsive dashboard for FestGuard.

Include:

- Total events and attendees.
- Available and occupied venues.
- Volunteer availability.
- Remaining festival budget.
- Event status overview.
- Critical alerts and notifications.

Use a professional SaaS-style interface with clear visualizations.

## Prompt 3: Event and Venue Management

Develop an event management module that allows organizers to:

- Create and manage 30 events.
- Categorize events into Technical, Cultural, and Sports.
- Assign venues based on capacity.
- Monitor event schedules.
- Detect venue conflicts.
- Handle venue unavailability.

## Prompt 4: Volunteer Management

Create a volunteer management system for 50 volunteers.

Features:

- Volunteer availability tracking.
- Shift management.
- Event assignment.
- Workload tracking.
- Scheduling conflict detection.
- Volunteer reassignment during emergencies.

## Prompt 5: Budget Management

Develop a budget management module with an initial remaining budget of ₹5,00,000.

Features:

- Track event expenses.
- Calculate operating costs.
- Monitor remaining funds.
- Estimate emergency expenses.
- Prevent overspending.
- Display budget utilization visually.

## Prompt 6: Crisis Management Engine

Build a crisis management engine that handles unexpected situations such as:

- Venue closures.
- Volunteer shortages.
- Event delays.
- Budget limitations.
- Scheduling conflicts.

When a crisis occurs, analyze its impact and recommend alternative arrangements.

Prioritize events based on importance, available resources, venue capacity, and budget.

## Prompt 7: Automatic Rescheduling

Develop a scheduling mechanism that identifies affected events and suggests alternative venues, timings, and volunteer assignments.

Ensure that:

- Venue capacities are respected.
- Volunteer shifts do not overlap.
- Event priorities are considered.
- Budget constraints are maintained.
- Unaffected events continue operating.

## Prompt 8: Testing and Optimization

Test the complete application for:

- Functional errors.
- API failures.
- Database connectivity.
- Scheduling conflicts.
- Budget calculation accuracy.
- Responsive design.
- Error handling.

Optimize the application for reliability and performance.

# 7. AI-Assisted Debugging & Problem Solving

During development, debugging assistance was used to investigate application errors and improve functionality.

The debugging workflow included:

1. Identifying unexpected application behavior.
2. Examining relevant frontend and backend code.
3. Investigating API communication and database issues.
4. Reviewing possible causes of errors.
5. Applying appropriate code changes.
6. Retesting the affected functionality.

### Areas of Debugging

- React component rendering issues.
- Event creation and management functionality.
- Frontend-backend communication.
- API response handling.
- MongoDB connectivity.
- Authentication and session-related issues.
- Deployment configuration.

AI suggestions were evaluated before applying changes, and affected features were tested after modifications.

# 8. AI-Assisted Testing & Validation

FestGuard was designed around the hackathon's crisis management requirements.

The following scenarios were considered for functional validation:

### Test Case 1: Initial Festival Setup

- 5,000 attendees.
- 50 volunteers.
- 10 venues.
- 30 events.
- ₹5,00,000 remaining budget.

Expected Result: The application should represent the initial festival resources and operational status correctly.

### Test Case 2: Venue Closures

Simulate two venue closures.

Expected Result:

- Identify affected events.
- Find suitable alternative venues.
- Respect venue capacity.
- Minimize scheduling conflicts.

### Test Case 3: Speaker Cancellation and Sponsor Withdrawal

Simulate a speaker cancellation and sponsor withdrawal.

Expected Result:

- Identify affected activities.
- Reflect relevant operational and financial changes.
- Provide appropriate recommendations.

### Test Case 4: Budget Reduction

Reduce the available budget by 30%, from ₹5,00,000 to ₹3,50,000.

Expected Result:

- Recalculate available funds.
- Identify budget constraints.
- Prioritize essential expenses.
- Recommend feasible adjustments.

### Test Case 5: Alternative Venue Allocation

Allocate an alternative venue for a workshop involving 200 participants.

Expected Result:

- Identify a venue with sufficient capacity.
- Check availability.
- Avoid scheduling conflicts.

**Testing Note:** These are the required validation scenarios. Actual execution results should be recorded separately after each scenario is tested.

# 9. Development Iterations & Improvements

The project was developed incrementally rather than implementing every feature at once.

The development process followed these stages:

### Iteration 1: Initial Planning

- Selected the problem statement.
- Defined the festival scenario.
- Planned the application architecture.
- Divided frontend and backend responsibilities.

### Iteration 2: Core Development

- Implemented frontend and backend structure.
- Developed event and venue management.
- Added volunteer management.
- Implemented budget-related functionality.

### Iteration 3: Crisis Management

- Developed crisis management functionality.
- Worked on alternative resource allocation.
- Implemented scheduling and rescheduling logic.
- Improved operational recommendations.

### Iteration 4: Debugging and Refinement

- Investigated application errors.
- Improved frontend interactions.
- Reviewed API communication.
- Refined application behavior.

### Iteration 5: Deployment

- Configured MongoDB Atlas.
- Configured backend environment variables.
- Deployed backend and frontend using Render.
- Tested the deployed application.

# 10. Human Contributions & Decision Making

AI tools supported the development process, but project direction, feature selection, implementation decisions, and validation remained part of the team's responsibilities.

Human contributions included:

- Selecting the hackathon problem statement.
- Defining the festival scenario.
- Dividing development responsibilities.
- Reviewing AI-generated suggestions.
- Adapting implementation to project requirements.
- Integrating frontend and backend components.
- Identifying application issues.
- Evaluating functionality.
- Preparing the application for deployment.

The team remained responsible for the final implementation and project decisions.

# 11. Technology Stack

| Technology | Purpose |
|---|---|
| React.js | Frontend development |
| JavaScript | Application logic |
| Node.js | Backend runtime |
| Express.js | REST API development |
| MongoDB Atlas | Cloud database |
| Git & GitHub | Version control |
| Render | Application deployment |

# 12. Development Guidelines

The following development practices were considered:

1. Maintain clean and reusable code.
2. Follow proper frontend and backend architecture.
3. Use appropriate API validation.
4. Handle errors gracefully.
5. Protect sensitive environment variables.
6. Maintain database consistency.
7. Use responsive UI components.
8. Test major functionalities before deployment.
9. Maintain proper communication between frontend and backend.
10. Review AI-generated code before integration.

# 13. Deployment & Final Application

FestGuard was prepared for online access using Render.

Deployment involved:

- Frontend hosting.
- Backend hosting.
- MongoDB Atlas connectivity.
- Environment variable configuration.
- Frontend-backend integration.
- Deployment verification.

**Live Application:** https://festguard-3.onrender.com

**GitHub Repository:** https://github.com/satyamkumarkewot/FestGuard-

# 14. Expected Outcome

FestGuard aims to provide a centralized platform where college festival organizers can:

- Monitor festival operations.
- Manage events and venues.
- Track volunteer availability.
- Monitor and control expenses.
- Respond to unexpected crises.
- Reassign available resources.
- Minimize operational disruptions.
- Keep as many festival events running as possible.

The ultimate goal is to make college festival management smarter, more organized, and more resilient during unexpected situations.

# 15. Project Credits

**Project Name:** FestGuard – Smart College Fest Crisis Manager

**Hackathon Problem:** Problem 3 – The Crisis Manager

**Developed By:**

- Satyam Kumar Kewot – Backend Developer
- Prince Yadav – Frontend Developer

**Project Approach:** Collaborative Development

**Project Objective:** Building a smart solution for college festival crisis management.

---

**Documentation Purpose:** This file provides transparency into the AI-assisted planning, development, debugging, and testing workflow used while building FestGuard.
