# EyeROV Equipment Tracker

A small, responsive equipment inventory app for operations teams. It provides a JSON API backed by MongoDB, JWT-based login, and live updates to every authenticated browser tab using Socket.IO.

## Features

- Add, edit, list, search, filter, and delete equipment.
- Track each item's name, type, status, and last-updated time.
- See fleet totals by status.
- Changes are broadcast to all connected tabs and their lists refresh automatically.
- User registration and login with scrypt-hashed passwords and an HTTP-only JWT cookie.
- Docker Compose setup with a persistent MongoDB data volume.

## Project structure

The backend follows MVC with Express routes as the request-routing layer:

```text
server.js                    Application entry point
src/app.js                   Dependency wiring and Express/Socket.IO setup
src/config/database.js       MongoDB connection setup
src/models/                  Mongoose schemas and data access
src/controllers/             Authentication and equipment request handling
src/routes/                  API route definitions
src/middleware/              Authentication and error handling
UI/                           Browser UI (view layer), styles, and client behavior
tests/                       API and Socket.IO integration tests
```

## Run locally

Requirements: Node.js 20 or newer, npm, and MongoDB. You can use an installed MongoDB server or start the Compose database.

```sh
npm install
npm start
```

The app loads `.env` automatically. If you need a new environment file, copy `.env.example` to `.env` and set `MONGODB_URI` to your MongoDB connection string and `JWT_SECRET` to a stable, long random secret.

```powershell
docker compose up -d mongodb
npm start
```

Open [http://localhost:3000](http://localhost:3000), choose **Create an account**, register, then sign in. To use an already-installed MongoDB server, set `MONGODB_URI` in `.env`, for example:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/eyerov-equipment-tracker
```

For MongoDB Atlas, use the Atlas connection string in `MONGODB_URI` and URL-encode special characters in the database username or password. Set a stable, high-entropy `JWT_SECRET` before deployment; `SESSION_SECRET` is accepted as a compatibility fallback for existing `.env` files. Set `COOKIE_SECURE=true` only when serving over HTTPS. JWTs expire after eight hours; signing out clears the HTTP-only cookie.

## Run with Docker

```sh
docker compose up --build
```

`docker compose up --build` starts both the app and a MongoDB service. Open [http://localhost:3000](http://localhost:3000), create an account, and sign in. Compose persists database files in the `mongodb-data` named volume. For MongoDB Atlas with Compose, set `MONGODB_URI_DOCKER` and `JWT_SECRET` in `.env`.

The previous SQLite database, if present under `data/`, is left untouched and is not automatically migrated.

For HTTPS behind a trusted reverse proxy, set `COOKIE_SECURE=true` in `.env` and configure the proxy to forward WebSocket upgrade requests.

## API

All equipment routes require a valid JWT. Login issues an eight-hour JWT in an HTTP-only cookie, sent automatically by the browser; API clients may instead send it as a bearer token. Socket.IO connections are authenticated with the same JWT cookie. Registration creates an account. Usernames are 3–32 letters, numbers, dots, underscores, or hyphens. Passwords must be 8–128 characters. Equipment and user data are stored in MongoDB.

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/auth/me` | Check whether the JWT is authenticated |
| `POST` | `/api/auth/register` | Register with `{ "username", "password" }` |
| `POST` | `/api/auth/login` | Sign in with `{ "username", "password" }` |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/equipment` | List equipment |
| `POST` | `/api/equipment` | Create `{ "name", "type", "status" }` |
| `PUT` | `/api/equipment/:id` | Replace an equipment item's fields |
| `DELETE` | `/api/equipment/:id` | Delete an item |

Valid statuses are `Available`, `In Use`, and `Maintenance`. Create and update return the saved record. Errors use JSON `{ "error": "..." }` responses.

Authenticated Socket.IO clients receive `equipment:changed` events after a create, update, or delete. Each event includes an `action` and the changed `item` or `id`.

## Tests

```sh
npm test
```
