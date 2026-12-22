# ◈ PIXELMART SERVER
### THE ENGINE BEHIND THE MARKETPLACE

<p align="center">
  <img src="https://img.shields.io/badge/PIXELMART-API%20ENGINE-0891B2?style=for-the-badge&labelColor=0B1220" alt="PixelMart Server"/>
</p>

<p align="center">
  <strong>Secure. Modular. Scalable.</strong>
  <br/>
  The backend infrastructure powering PixelMart's digital commerce ecosystem.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-Runtime-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/Express.js-Framework-FFFFFF?style=flat-square&logo=express&logoColor=black" alt="Express"/>
  <img src="https://img.shields.io/badge/TypeScript-Language-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/MongoDB-Database-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB"/>
  <img src="https://img.shields.io/badge/Mongoose-ODM-880000?style=flat-square" alt="Mongoose"/>
</p>

---

## ◈ SYSTEM OVERVIEW

PixelMart Server is the independent backend API powering the PixelMart Digital Marketplace.

It manages the application's core business logic, database operations, authentication, authorization, seller workflows, product operations, payments and administrative services.

The backend is developed as a separate service with a modular and layered architecture.

**One API. Multiple roles. A connected marketplace.**

---

## ⚙️ CORE CAPABILITIES

### 01 — Identity & Access

- Better Auth integration
- Email and password authentication
- Session-based authentication
- Role-based authorization
- Protected API routes
- User account status protection

### 02 — Marketplace Operations

- Product creation and management
- Public product retrieval
- Search and filtering
- Sorting and pagination
- Seller ownership validation
- Product review operations

### 03 — Seller Infrastructure

- Seller application workflow
- Admin approval and rejection
- Seller verification applications
- Verification status management
- Approved seller identification
- Seller-specific operations

### 04 — Commerce & Payments

- Checkout operations
- Order management
- Stripe integration
- Payment verification
- Payment status management

### 05 — Administration

- User management
- Role and account status operations
- Seller application review
- Seller verification review
- Marketplace analytics
- Administrative audit records

### 06 — Intelligence

- AI product recommendations
- Marketplace data operations
- Product discovery support

---

## ◈ ARCHITECTURE — LAYERED BY DESIGN

PixelMart uses a modular request-processing architecture.

```text
                CLIENT APPLICATION
                        │
                        ▼
                 EXPRESS ROUTER
                        │
                        ▼
              AUTHENTICATION LAYER
                        │
                        ▼
              AUTHORIZATION LAYER
                        │
                        ▼
                ZOD VALIDATION
                        │
                        ▼
                   CONTROLLER
                        │
                        ▼
                    SERVICE
                        │
                        ▼
                  REPOSITORY
                        │
                        ▼
               MONGODB / MONGOOSE
                        │
                        ▼
                  API RESPONSE
```

### Architectural Responsibilities

| Layer | Responsibility |
|---|---|
| Routes | Endpoint definitions |
| Middleware | Authentication and authorization |
| Validation | Request data validation |
| Controllers | HTTP request and response |
| Services | Business logic |
| Repositories | Database operations |
| Models | Database schema definitions |

---

## 🔐 SECURITY & AUTHORIZATION

Security is enforced at the backend rather than relying on frontend visibility.

### Supported Roles

| Role | Access |
|---|---|
| BUYER | Customer marketplace operations |
| SELLER | Seller marketplace operations |
| ADMIN | Administrative operations |

### Security Principles

- Server-side authentication checks
- Role-based authorization
- Zod request validation
- Seller and resource ownership checks
- Protected administrative endpoints
- Account status enforcement
- Backend payment verification
- Private environment configuration

---

## ◈ SELLER VERIFICATION ENGINE

A dedicated verification module manages seller identity-review applications.

### Verification Lifecycle

```text
NOT_SUBMITTED
      │
      ▼
   PENDING
    /   \
   ▼     ▼
APPROVED REJECTED
             │
             ▼
          REAPPLY
             │
             ▼
          PENDING
```

### Seller API

| Method | Endpoint |
|---|---|
| POST | `/api/seller-verifications` |
| GET | `/api/seller-verifications/me` |

### Admin API

| Method | Endpoint |
|---|---|
| GET | `/api/admin/seller-verifications` |
| GET | `/api/admin/seller-verifications/:id` |
| PATCH | `/api/admin/seller-verifications/:id/approve` |
| PATCH | `/api/admin/seller-verifications/:id/reject` |

Approved verification records determine whether a seller receives a public Verified Seller badge.

---

## 🧰 TECHNOLOGY STACK

| Technology | Responsibility |
|---|---|
| Node.js | Runtime environment |
| Express.js | REST API framework |
| TypeScript | Type safety |
| MongoDB | Primary database |
| Mongoose | Database modeling |
| Better Auth | Authentication |
| Zod | Request validation |
| Stripe | Payment integration |
| Vercel | Deployment |

---

## ◈ PROJECT STRUCTURE

```text
server/
│
├── src/
│   ├── config/
│   ├── middleware/
│   │
│   ├── modules/
│   │   ├── users/
│   │   ├── products/
│   │   ├── orders/
│   │   ├── payments/
│   │   ├── reviews/
│   │   ├── seller-applications/
│   │   ├── seller-verifications/
│   │   └── admin-audit/
│   │
│   ├── routes/
│   └── ...
│
├── package.json
├── tsconfig.json
└── README.md
```

---

## 🚀 LOCAL DEVELOPMENT

### Prerequisites

- Node.js
- npm
- MongoDB connection
- Git

### 01 — Clone Repository

```bash
git clone https://github.com/Atik-Hassan-Abddula/PixelMart-Server.git
```

### 02 — Navigate

```bash
cd PixelMart-Server
```

### 03 — Install Dependencies

```bash
npm install
```

### 04 — Environment Configuration

Create a private `.env` file in the project root.

Example configuration categories:

```env
NODE_ENV=development
PORT=5000

MONGODB_URI=your_mongodb_connection_string

BETTER_AUTH_SECRET=your_auth_secret
BETTER_AUTH_URL=your_backend_url

CLIENT_URL=your_frontend_url

STRIPE_SECRET_KEY=your_test_secret_key
```

Additional variables may be required by the existing application.

**Never publish real database credentials, API keys, payment secrets or authentication secrets.**

Use test payment credentials during development.

### 05 — Start Server

Use the development script defined in `package.json`.

```bash
npm run dev
```

### Available Commands

Check the project's `package.json` for the exact scripts.

```bash
npm run dev
npm run build
npm run start
npm run typecheck
npm test
```

---

## ◈ DATABASE & DATA MANAGEMENT

MongoDB is the primary persistence layer.

Mongoose supports:

- Schema definitions
- Database models
- Data validation
- Query operations
- Index management
- Persistent marketplace records

---

## 🌐 DEPLOYMENT

**Production API**

https://pixelmart-server-orpin.vercel.app

The backend is deployed independently from the frontend using Vercel.

---

## 🔗 CONNECTED SERVICES

| Service | Resource |
|---|---|
| Frontend Repository | [PixelMart Client](https://github.com/Atik-Hassan-Abddula/PixelMart-Client) |
| Frontend Website | [PixelMart Live](https://pixel-client-jade.vercel.app) |
| Backend Repository | [PixelMart Server](https://github.com/Atik-Hassan-Abddula/PixelMart-Server) |

---

## ◈ ENGINEERING PRINCIPLES

- Modular architecture
- Separation of concerns
- Backend-controlled permissions
- Strict request validation
- Reusable business services
- Secure database operations
- Maintainable code structure
- Independent deployment

---

## ✦ THE ENGINEERING VISION

> A reliable marketplace starts with a reliable foundation.

PixelMart Server is designed to provide the secure, structured and maintainable backend infrastructure needed for a modern digital commerce platform.

<p align="center">
  <strong>PIXELMART SERVER</strong>
  <br/>
  <sub>Engineering the foundation of digital commerce.</sub>
</p>
