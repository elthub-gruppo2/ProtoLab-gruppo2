# ProtoLab

## Overview
ProtoLab is a mini web application for supporting prototyping and testing activities in R&D / engineering contexts.

### Features
- Register prototypes and track their progress (Design/Build/Test/Ready)
- Associate test plans (test cases) with each prototype and record results
- Calculate a "readiness" metric based on executed tests
- Apply "gate" rules to declare a prototype ready
- Role-based access: Engineer (full CRUD) vs Coordinator (read-only)
- Custom styled dialog modals (no browser alerts/confirms)
- Italian-language UI

## Tech Stack
- **Backend:** Python 3.11 + Flask
- **Frontend:** HTML/CSS/JavaScript (served by Flask)
- **Database:** PostgreSQL (Replit built-in)
- **Production server:** Gunicorn

## Project Structure
```
app.py              - Flask application (API routes + DB init)
templates/
  index.html        - Main HTML template (SPA-like)
static/
  css/style.css     - Application styles
  js/app.js         - Frontend JavaScript
```

## Data Model
- **Prototype:** id, name, area (Space/Automotive/Industrial/Other), owner, targetDate, status (DESIGN/BUILD/TEST/READY)
- **TestCase:** id, prototype_id, title, type (FUNCTIONAL/ENVIRONMENTAL/INTEGRATION), result (NOT_RUN/PASS/FAIL)

## API Endpoints
- `GET /api/prototypes` - List all prototypes with their tests
- `POST /api/prototypes` - Create a new prototype
- `PUT /api/prototypes/<id>` - Update a prototype
- `DELETE /api/prototypes/<id>` - Delete a prototype
- `POST /api/prototypes/<id>/tests` - Add a test case
- `PUT /api/prototypes/<id>/tests/<test_id>` - Update a test case
- `DELETE /api/prototypes/<id>/tests/<test_id>` - Delete a test case
- `GET /api/prototypes/<id>/readiness` - Get readiness metrics and gate status

## Running
- Development: `python app.py` (port 5000)
- Production: `gunicorn --bind=0.0.0.0:5000 app:app`
