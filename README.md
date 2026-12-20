# SlotRescue – Intelligent Appointment Cancellation Recovery Platform

SlotRescue is a MERN-stack platform that automatically recovers cancelled clinic appointment slots by matching and sending time-limited recovery offers to eligible waiting-list patients.

> **Status:** Stage 1 – Environment and Project Initialization (Bootstrap)

## Prerequisites
- Node.js >= 20
- npm >= 10
- MongoDB Atlas cluster (replica set required for ACID transactions)

## Quick Start

1. **Install dependencies**
   ```bash
   npm run install:all
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` at the project root (or `server/.env`) and fill in your `MONGO_URI` and `JWT_SECRET`.

3. **Run in development**
   Start backend (`http://localhost:5000`) and frontend (`http://localhost:5173`) in separate terminals:
   ```bash
   npm run dev:server
   npm run dev:client
   ```

4. **Health Check**
   Visit `http://localhost:5000/api/v1/health` or open `http://localhost:5173` to verify API and database connectivity.

## Documentation
- [Project Specification](PROJECT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Specification](docs/API_SPECIFICATION.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Testing Strategy](docs/TESTING_STRATEGY.md)
