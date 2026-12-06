# hm ad World — Full Stack Project Management (Angular + NestJS + PostgreSQL)

Full-stack implementation of the **hm ad World** project management prototype with role-based and scope-based access control (`none` | `own` | `team` | `all`), all 17 feature tabs, reusable modal forms, drag-and-drop Kanban board, and PostgreSQL schema.

## Folder Structure

```
hm-ad-world/
├── api/                 # Node.js + NestJS + TypeScript + Prisma REST API
├── web/                 # Angular 18 standalone components + glassmorphic light/dark UI
├── db/                  # Raw PostgreSQL DDL (schema.sql)
└── docker-compose.yml   # PostgreSQL 16 + NestJS API containers
```

## Quick Start (e.g. in `E:\hm-ad-world`)

### 1. Start PostgreSQL (Docker)
```bash
docker compose up -d postgres
```

### 2. Setup & Seed the Node.js API (`/api`)
```bash
cd api
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npx prisma db seed
npm run start:dev
```
The API runs at `http://localhost:3000/api`.

### 3. Setup & Run Angular Frontend (`/web`)
```bash
cd web
npm install
npm start
```
Open `http://localhost:4200`.

### Demo Accounts (seeded)
| Role | Email | Password |
| :--- | :--- | :--- |
| CEO | `ceo@company.com` | `ChangeMe123!` |
| Manager | `manager@company.com` | `Manager123!` |
| Employee | `employee@company.com` | `Employee123!` |
