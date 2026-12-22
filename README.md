# ◈ PIXELMART SERVER

### THE ENGINEERING CORE OF A DIGITAL MARKETPLACE

<p align="center">
  <img src="https://img.shields.io/badge/PIXELMART-BACKEND%20ENGINE-0891B2?style=for-the-badge&labelColor=0B1220" alt="PixelMart Server"/>
</p>

<p align="center">
  <strong>Secure. Modular. Reliable. Scalable.</strong>
  <br/>
  The backend infrastructure powering the PixelMart digital commerce ecosystem.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-Runtime-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/Express-5.3-000000?style=flat-square&logo=express&logoColor=white" alt="Express"/>
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/MongoDB-Database-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB"/>
  <img src="https://img.shields.io/badge/Mongoose-ODM-880000?style=flat-square" alt="Mongoose"/>
  <img src="https://img.shields.io/badge/Better%20Auth-Authentication-111827?style=flat-square" alt="Better Auth"/>
  <img src="https://img.shields.io/badge/Stripe-Payments-635BFF?style=flat-square&logo=stripe&logoColor=white" alt="Stripe"/>
  <img src="https://img.shields.io/badge/Zod-Validation-3068B7?style=flat-square" alt="Zod"/>
</p>

---

## ◈ 01. PROJECT OVERVIEW

**PixelMart Server** is the independent backend API powering PixelMart, a digital marketplace where buyers discover and purchase digital products, sellers manage their marketplace activities, and administrators oversee platform operations.

The backend provides the business logic, data persistence, authentication, authorization, payment processing, product management, seller workflows, and administrative services required by the PixelMart Client.

It is built with:

- Node.js
- Express.js
- TypeScript
- MongoDB
- Mongoose
- Better Auth
- Zod
- Stripe

The application follows a modular backend architecture with dedicated controllers, services, repositories, models, routes, and validations.

### Project Information

| Property | Details |
|---|---|
| Project Name | PixelMart Server |
| Application Type | REST API / Backend Service |
| Runtime | Node.js |
| Framework | Express.js |
| Language | TypeScript |
| Database | MongoDB |
| ODM | Mongoose |
| Authentication | Better Auth |
| Validation | Zod |
| Payment Provider | Stripe |
| Deployment | Vercel |
| Frontend | PixelMart Client |

### Production API

**https://pixelmart-server-orpin.vercel.app**

### Repository

**[GitHub — PixelMart Server](https://github.com/Atik-Hassan-Abddula/PixelMart-Server)**

---

## ✦ 02. BACKEND RESPONSIBILITIES

PixelMart Server is responsible for the marketplace's authoritative business operations.

### Identity & Authentication

- User authentication.
- Better Auth integration.
- Email and password authentication support.
- Authentication session handling.
- JWT-related utilities.
- Password-related utilities.
- User account management.
- Role-based access control.

### Marketplace Management

- Product creation and management.
- Public product discovery.
- Product status management.
- Product categories.
- Product uploads and storage.
- Seller product operations.
- Product search and retrieval.

### Commerce Operations

- Buyer order management.
- Seller order management.
- Administrative order management.
- Download-related order operations.
- Payment initiation.
- Payment verification.
- Stripe webhook processing.

### Seller Management

- Seller application submission.
- Seller application review.
- Seller approval and rejection.
- Seller verification applications.
- Seller verification review.
- Seller finance and earnings.
- Seller analytics.

### Marketplace Administration

- Administrative user management.
- User role updates.
- Account status management.
- Seller application review.
- Seller verification review.
- Administrative audit records.
- Dashboard statistics.
- Payment administration.

### AI & Recommendations

- AI recommendation API.
- Recommendation-related service.
- AI conversation persistence.
- AI request validation.

---

## ◈ 03. SYSTEM ARCHITECTURE

PixelMart uses a modular and layered architecture to separate HTTP handling, business logic, validation, and database operations.

### Request Lifecycle

```text
                 PIXELMART CLIENT
                         │
                         ▼
                    HTTP REQUEST
                         │
                         ▼
                  EXPRESS APPLICATION
                         │
                         ▼
                   GLOBAL MIDDLEWARE
                         │
                         ▼
                    API ROUTER
                         │
                         ▼
                AUTHENTICATION CHECK
                         │
                         ▼
                AUTHORIZATION CHECK
                         │
                         ▼
                 REQUEST VALIDATION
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
                  RESPONSE HANDLING
                         │
                         ▼
                   PIXELMART CLIENT
```

### Layer Responsibilities

| Layer | Responsibility |
|---|---|
| Application | Initializes Express and application-level middleware |
| Routes | Defines API endpoints and middleware composition |
| Middlewares | Handles authentication, permissions, validation, and errors |
| Controllers | Receives HTTP requests and sends responses |
| Services | Implements business rules and workflows |
| Repositories | Encapsulates database queries and persistence operations |
| Models | Defines MongoDB/Mongoose data structures |
| Validations | Validates request payloads and parameters |
| Types | Defines shared module-specific types and constants |
| Config | Handles database, authentication, environment, and payment configuration |

### Why This Architecture?

- Separates business logic from HTTP handling.
- Makes individual modules easier to maintain.
- Encourages reusable services.
- Keeps database operations organized.
- Supports isolated unit and integration-style tests.
- Makes future marketplace features easier to introduce.

---

## ◈ 04. COMPLETE BACKEND PROJECT STRUCTURE

The following structure is based on the supplied `server/src` directory.

```text
server/
│
├── src/
│   │
│   ├── app.ts
│   ├── server.ts
│   │
│   ├── config/
│   │   ├── auth.ts
│   │   ├── db-safety.test.ts
│   │   ├── db-safety.ts
│   │   ├── db.test.ts
│   │   ├── db.ts
│   │   ├── env.ts
│   │   └── stripe.ts
│   │
│   ├── middlewares/
│   │   ├── active-user.ts
│   │   ├── auth.ts
│   │   ├── authorize.ts
│   │   ├── better-auth-session.test.ts
│   │   ├── better-auth-session.ts
│   │   ├── ensure-db-connection.test.ts
│   │   ├── ensure-db-connection.ts
│   │   ├── global-error.test.ts
│   │   ├── global-error.ts
│   │   ├── not-found.ts
│   │   └── validate-request.ts
│   │
│   ├── modules/
│   │   │
│   │   ├── admin-audit/
│   │   │   ├── models/
│   │   │   │   └── admin-audit.model.ts
│   │   │   ├── repositories/
│   │   │   │   ├── admin-audit.repository.test.ts
│   │   │   │   └── admin-audit.repository.ts
│   │   │   ├── services/
│   │   │   │   ├── admin-audit.service.test.ts
│   │   │   │   └── admin-audit.service.ts
│   │   │   └── types/
│   │   │       └── admin-audit.types.ts
│   │   │
│   │   ├── ai/
│   │   │   ├── controllers/
│   │   │   │   └── ai.controller.ts
│   │   │   ├── models/
│   │   │   │   └── ai-conversation.model.ts
│   │   │   ├── repositories/
│   │   │   │   └── ai-conversation.repository.ts
│   │   │   ├── routes/
│   │   │   │   └── ai.route.ts
│   │   │   ├── services/
│   │   │   │   └── ai-recommendation.service.ts
│   │   │   └── validations/
│   │   │       └── ai.validation.ts
│   │   │
│   │   ├── auth/
│   │   │   ├── controllers/
│   │   │   │   └── auth.controller.ts
│   │   │   ├── routes/
│   │   │   │   └── auth.route.ts
│   │   │   ├── services/
│   │   │   │   ├── auth.service.ts
│   │   │   │   └── login.service.ts
│   │   │   ├── utils/
│   │   │   │   ├── jwt.ts
│   │   │   │   └── password.ts
│   │   │   └── validations/
│   │   │       └── auth.validation.ts
│   │   │
│   │   ├── categories/
│   │   │   ├── controllers/
│   │   │   │   ├── category.controller.ts
│   │   │   │   └── seller-category.controller.ts
│   │   │   ├── models/
│   │   │   │   └── category.model.ts
│   │   │   ├── repositories/
│   │   │   │   └── category.repository.ts
│   │   │   ├── routes/
│   │   │   │   ├── category.route.ts
│   │   │   │   └── seller-category.route.ts
│   │   │   ├── services/
│   │   │   │   └── category.service.ts
│   │   │   ├── types/
│   │   │   │   └── category.constants.ts
│   │   │   └── validations/
│   │   │       └── category.validation.ts
│   │   │
│   │   ├── dashboard/
│   │   │   ├── controllers/
│   │   │   │   ├── dashboard.controller.ts
│   │   │   │   └── seller-finance.controller.ts
│   │   │   ├── routes/
│   │   │   │   ├── dashboard.route.ts
│   │   │   │   ├── seller-analytics.route.ts
│   │   │   │   └── seller-earnings.route.ts
│   │   │   └── services/
│   │   │       ├── dashboard.service.ts
│   │   │       ├── seller-finance.helpers.test.ts
│   │   │       └── seller-finance.service.ts
│   │   │
│   │   ├── orders/
│   │   │   ├── controllers/
│   │   │   │   ├── admin-order.controller.ts
│   │   │   │   ├── buyer-order-download.controller.ts
│   │   │   │   ├── buyer-order.controller.ts
│   │   │   │   └── seller-order.controller.ts
│   │   │   ├── models/
│   │   │   │   └── order.model.ts
│   │   │   ├── repositories/
│   │   │   │   └── order.repository.ts
│   │   │   ├── routes/
│   │   │   │   ├── admin-order.route.ts
│   │   │   │   ├── buyer-order.route.ts
│   │   │   │   └── seller-order.route.ts
│   │   │   ├── services/
│   │   │   │   ├── buyer-order.service.ts
│   │   │   │   ├── order-download.service.ts
│   │   │   │   ├── seller-order.service.test.ts
│   │   │   │   └── seller-order.service.ts
│   │   │   ├── types/
│   │   │   │   ├── order-status.ts
│   │   │   │   └── order.constants.ts
│   │   │   └── validations/
│   │   │       ├── order.validation.ts
│   │   │       ├── seller-order.validation.test.ts
│   │   │       └── seller-order.validation.ts
│   │   │
│   │   ├── payments/
│   │   │   ├── controllers/
│   │   │   │   ├── admin-payment.controller.test.ts
│   │   │   │   ├── admin-payment.controller.ts
│   │   │   │   ├── payment.controller.ts
│   │   │   │   └── stripe-webhook.controller.ts
│   │   │   ├── models/
│   │   │   │   ├── payment.model.ts
│   │   │   │   └── stripe-webhook-event.model.ts
│   │   │   ├── repositories/
│   │   │   │   ├── payment.repository.ts
│   │   │   │   └── stripe-webhook-event.repository.ts
│   │   │   ├── routes/
│   │   │   │   ├── admin-payment.route.ts
│   │   │   │   ├── payment.route.ts
│   │   │   │   └── stripe-webhook.route.ts
│   │   │   ├── services/
│   │   │   │   ├── stripe-checkout-verification.service.ts
│   │   │   │   ├── stripe-checkout.service.ts
│   │   │   │   └── stripe-webhook.service.ts
│   │   │   ├── types/
│   │   │   │   ├── payment-status.ts
│   │   │   │   ├── payment.constants.ts
│   │   │   │   └── webhook-event.constants.ts
│   │   │   └── validations/
│   │   │       ├── payment.validation.test.ts
│   │   │       └── payment.validation.ts
│   │   │
│   │   ├── products/
│   │   │   ├── controllers/
│   │   │   │   ├── admin-product.controller.ts
│   │   │   │   ├── public-product.controller.ts
│   │   │   │   ├── seller-product-upload.controller.ts
│   │   │   │   └── seller-product.controller.ts
│   │   │   ├── models/
│   │   │   │   └── product.model.ts
│   │   │   ├── repositories/
│   │   │   │   └── product.repository.ts
│   │   │   ├── routes/
│   │   │   │   ├── admin-product.route.ts
│   │   │   │   ├── public-product.route.ts
│   │   │   │   ├── seller-product-upload.route.ts
│   │   │   │   └── seller-product.route.ts
│   │   │   ├── services/
│   │   │   │   ├── admin-product.service.ts
│   │   │   │   ├── product-storage.service.ts
│   │   │   │   ├── product.service.ts
│   │   │   │   ├── public-product-image.service.ts
│   │   │   │   ├── public-product.service.test.ts
│   │   │   │   ├── public-product.service.ts
│   │   │   │   ├── seller-product-upload.service.test.ts
│   │   │   │   └── seller-product-upload.service.ts
│   │   │   ├── types/
│   │   │   │   ├── product-status.ts
│   │   │   │   └── product.constants.ts
│   │   │   └── validations/
│   │   │       ├── admin-product.validation.ts
│   │   │       ├── product.validation.ts
│   │   │       ├── public-product.validation.test.ts
│   │   │       └── public-product.validation.ts
│   │   │
│   │   ├── public-home/
│   │   │   ├── controllers/
│   │   │   │   └── public-home.controller.ts
│   │   │   ├── routes/
│   │   │   │   └── public-home.route.ts
│   │   │   └── services/
│   │   │       └── public-home.service.ts
│   │   │
│   │   ├── reviews/
│   │   │   ├── controllers/
│   │   │   │   └── review.controller.ts
│   │   │   ├── models/
│   │   │   │   └── review.model.ts
│   │   │   ├── repositories/
│   │   │   │   └── review.repository.ts
│   │   │   ├── routes/
│   │   │   │   └── review.route.ts
│   │   │   ├── services/
│   │   │   │   └── review.service.ts
│   │   │   ├── types/
│   │   │   │   ├── review-status.ts
│   │   │   │   └── review.constants.ts
│   │   │   └── validations/
│   │   │       └── review.validation.ts
│   │   │
│   │   ├── seller-applications/
│   │   │   ├── controllers/
│   │   │   │   └── seller-application.controller.ts
│   │   │   ├── models/
│   │   │   │   └── seller-application.model.ts
│   │   │   ├── repositories/
│   │   │   │   └── seller-application.repository.ts
│   │   │   ├── routes/
│   │   │   │   └── seller-application.route.ts
│   │   │   ├── services/
│   │   │   │   └── seller-application.service.ts
│   │   │   ├── types/
│   │   │   │   └── seller-application-status.ts
│   │   │   └── validations/
│   │   │       └── seller-application.validation.ts
│   │   │
│   │   ├── seller-verifications/
│   │   │   ├── controllers/
│   │   │   │   ├── admin-seller-verification.controller.ts
│   │   │   │   └── seller-verification.controller.ts
│   │   │   ├── models/
│   │   │   │   └── seller-verification.model.ts
│   │   │   ├── repositories/
│   │   │   │   └── seller-verification.repository.ts
│   │   │   ├── routes/
│   │   │   │   ├── admin-seller-verification.route.ts
│   │   │   │   └── seller-verification.route.ts
│   │   │   ├── services/
│   │   │   │   ├── seller-verification.admin.service.test.ts
│   │   │   │   ├── seller-verification.service.test.ts
│   │   │   │   └── seller-verification.service.ts
│   │   │   ├── types/
│   │   │   │   └── seller-verification.types.ts
│   │   │   └── validations/
│   │   │       ├── seller-verification.validation.test.ts
│   │   │       └── seller-verification.validation.ts
│   │   │
│   │   └── users/
│   │       ├── controllers/
│   │       │   └── user.controller.ts
│   │       ├── models/
│   │       │   └── user.model.ts
│   │       ├── repositories/
│   │       │   └── user.repository.ts
│   │       ├── routes/
│   │       │   └── user.route.ts
│   │       ├── services/
│   │       │   ├── admin-user.service.ts
│   │       │   └── user-profile.service.ts
│   │       └── types/
│   │           └── roles.ts
│   │
│   ├── routes/
│   │   └── index.ts
│   │
│   ├── scripts/
│   │   ├── bootstrap-admin-input.test.ts
│   │   ├── bootstrap-admin-input.ts
│   │   ├── bootstrap-admin.ts
│   │   ├── replace-homepage-preview-thumbnails.ts
│   │   ├── seed-homepage-preview.ts
│   │   ├── seed-pixelmart-test.ts
│   │   ├── verify-gridfs-storage.ts
│   │   └── assets/
│   │       └── homepage-preview-thumbnails/
│   │           ├── old-to-new-thumbnail-map.v2.json
│   │           ├── pixelmart-preview-agency-website-template.png
│   │           ├── pixelmart-preview-agency-website-template.svg
│   │           ├── pixelmart-preview-freelance-pricing-ebook.png
│   │           ├── pixelmart-preview-freelance-pricing-ebook.svg
│   │           ├── pixelmart-preview-icon-pack.png
│   │           ├── pixelmart-preview-icon-pack.svg
│   │           ├── pixelmart-preview-illustration-set.png
│   │           ├── pixelmart-preview-illustration-set.svg
│   │           ├── pixelmart-preview-marketing-slides-template.png
│   │           ├── pixelmart-preview-marketing-slides-template.svg
│   │           ├── pixelmart-preview-mobile-app-ui-kit.png
│   │           ├── pixelmart-preview-mobile-app-ui-kit.svg
│   │           ├── pixelmart-preview-node-api-boilerplate.png
│   │           ├── pixelmart-preview-node-api-boilerplate.svg
│   │           ├── pixelmart-preview-pitch-deck-template.png
│   │           ├── pixelmart-preview-pitch-deck-template.svg
│   │           ├── pixelmart-preview-portfolio-website-template.png
│   │           ├── pixelmart-preview-portfolio-website-template.svg
│   │           ├── pixelmart-preview-react-admin-starter.png
│   │           ├── pixelmart-preview-react-admin-starter.svg
│   │           ├── pixelmart-preview-ui-dashboard-kit.png
│   │           ├── pixelmart-preview-ui-dashboard-kit.svg
│   │           ├── pixelmart-preview-ux-research-ebook.png
│   │           └── pixelmart-preview-ux-research-ebook.svg
│   │
│   ├── services/
│   │   └── storage/
│   │       ├── storage.errors.ts
│   │       ├── storage.service.ts
│   │       ├── storage.types.ts
│   │       ├── upload-validation.config.ts
│   │       ├── upload-validation.test.ts
│   │       └── upload-validation.ts
│   │
│   └── utils/
│       ├── api-response.ts
│       ├── date-range.test.ts
│       └── date-range.ts
│
├── package.json
├── package-lock.json
├── tsconfig.json
└── README.md
```

---

## ◈ 05. ROOT APPLICATION FILES

### `src/app.ts`

The Express application entry configuration.

Its application-level responsibilities include configuring the Express application and integrating the application's middleware and route structure.

### `src/server.ts`

The server startup entry point.

It is the script targeted by the development command:

```bash
npm run dev
```

### `src/routes/index.ts`

Central API route registration point.

Feature-specific routers are connected through the application's route structure.

---

## ◈ 06. CONFIGURATION LAYER

Location: `src/config/`

| File | Responsibility |
|---|---|
| `auth.ts` | Better Auth configuration |
| `db.ts` | Database connection configuration |
| `db-safety.ts` | Database safety controls |
| `db-safety.test.ts` | Tests for database safety behavior |
| `db.test.ts` | Database configuration/connection tests |
| `env.ts` | Environment configuration and validation |
| `stripe.ts` | Stripe integration configuration |

### Configuration Principles

- Keep environment-specific values outside application source.
- Validate required configuration.
- Separate database and payment configuration.
- Protect sensitive authentication and payment credentials.
- Test database safety behavior independently.

---

## ◈ 07. MIDDLEWARE ARCHITECTURE

Location: `src/middlewares/`

| File | Responsibility |
|---|---|
| `active-user.ts` | Active account status enforcement |
| `auth.ts` | Authentication middleware |
| `authorize.ts` | Role-based authorization |
| `better-auth-session.ts` | Better Auth session middleware |
| `better-auth-session.test.ts` | Session middleware tests |
| `ensure-db-connection.ts` | Ensures database connection before relevant operations |
| `ensure-db-connection.test.ts` | Database connection middleware tests |
| `global-error.ts` | Centralized error handling |
| `global-error.test.ts` | Error middleware tests |
| `not-found.ts` | Handles unmatched routes |
| `validate-request.ts` | Request validation middleware |

### Authentication vs Authorization

**Authentication** answers:

> Who is making this request?

**Authorization** answers:

> Is this user allowed to perform this operation?

The backend uses separate middleware responsibilities so that protected operations are not secured only by frontend UI restrictions.

### Account Status Protection

The active-user middleware provides an additional account-status control for authenticated operations.

### Request Validation

The request validation middleware works with module validation schemas to check incoming data before business logic executes.

---

## ◈ 08. BUSINESS MODULES

The `src/modules/` directory contains the core marketplace features.

Each module owns a specific business responsibility.

### 8.1 Admin Audit Module

Location: `src/modules/admin-audit/`

**Purpose:** Maintain administrative audit records for important administrative actions.

| File | Responsibility |
|---|---|
| `admin-audit.model.ts` | Audit record data model |
| `admin-audit.repository.ts` | Audit database operations |
| `admin-audit.repository.test.ts` | Repository tests |
| `admin-audit.service.ts` | Audit business logic |
| `admin-audit.service.test.ts` | Service tests |
| `admin-audit.types.ts` | Audit action and target types |

**Key responsibilities:**

- Store administrative activity records.
- Organize audit persistence.
- Reuse audit services across administrative features.
- Support accountability and traceability.

### 8.2 AI Module

Location: `src/modules/ai/`

**Purpose:** Provide AI-related backend operations and recommendation functionality.

| File | Responsibility |
|---|---|
| `ai.controller.ts` | Handles AI HTTP requests |
| `ai-conversation.model.ts` | Conversation persistence model |
| `ai-conversation.repository.ts` | Conversation database operations |
| `ai.route.ts` | AI API route definitions |
| `ai-recommendation.service.ts` | Recommendation business logic |
| `ai.validation.ts` | AI request validation |

**Responsibilities:**

- Handle recommendation requests.
- Coordinate recommendation processing.
- Validate incoming AI requests.
- Persist conversation-related data through the conversation repository.

### 8.3 Authentication Module

Location: `src/modules/auth/`

**Purpose:** Handle application-specific authentication workflows and supporting utilities.

| File | Responsibility |
|---|---|
| `auth.controller.ts` | Authentication HTTP handling |
| `auth.route.ts` | Authentication route definitions |
| `auth.service.ts` | Authentication business logic |
| `login.service.ts` | Login-related service logic |
| `jwt.ts` | JWT-related utility functions |
| `password.ts` | Password-related utility functions |
| `auth.validation.ts` | Authentication request validation |

Better Auth is configured separately in the configuration layer.

### 8.4 Categories Module

Location: `src/modules/categories/`

**Purpose:** Manage marketplace categories and seller-facing category operations.

| File | Responsibility |
|---|---|
| `category.controller.ts` | General category request handling |
| `seller-category.controller.ts` | Seller category request handling |
| `category.model.ts` | Category database model |
| `category.repository.ts` | Category database operations |
| `category.route.ts` | General category routes |
| `seller-category.route.ts` | Seller category routes |
| `category.service.ts` | Category business logic |
| `category.constants.ts` | Category constants |
| `category.validation.ts` | Category request validation |

### 8.5 Dashboard Module

Location: `src/modules/dashboard/`

**Purpose:** Provide dashboard and seller financial/analytics services.

| File | Responsibility |
|---|---|
| `dashboard.controller.ts` | Dashboard HTTP operations |
| `seller-finance.controller.ts` | Seller finance request handling |
| `dashboard.route.ts` | Dashboard routes |
| `seller-analytics.route.ts` | Seller analytics routes |
| `seller-earnings.route.ts` | Seller earnings routes |
| `dashboard.service.ts` | Dashboard business logic |
| `seller-finance.service.ts` | Seller finance business logic |
| `seller-finance.helpers.test.ts` | Seller finance helper tests |

### 8.6 Orders Module

Location: `src/modules/orders/`

**Purpose:** Manage buyer, seller, and administrator order operations.

| File | Responsibility |
|---|---|
| `admin-order.controller.ts` | Administrative order operations |
| `buyer-order.controller.ts` | Buyer order operations |
| `buyer-order-download.controller.ts` | Buyer download operations |
| `seller-order.controller.ts` | Seller order operations |
| `order.model.ts` | Order database model |
| `order.repository.ts` | Order persistence |
| `admin-order.route.ts` | Administrative order routes |
| `buyer-order.route.ts` | Buyer order routes |
| `seller-order.route.ts` | Seller order routes |
| `buyer-order.service.ts` | Buyer order business logic |
| `order-download.service.ts` | Order download business logic |
| `seller-order.service.ts` | Seller order business logic |
| `seller-order.service.test.ts` | Seller order service tests |
| `order-status.ts` | Order status definitions |
| `order.constants.ts` | Order constants |
| `order.validation.ts` | Order request validation |
| `seller-order.validation.ts` | Seller order validation |
| `seller-order.validation.test.ts` | Seller validation tests |

**Business responsibilities:**

- Buyer order retrieval and management.
- Seller order operations.
- Administrative order operations.
- Download-related operations.
- Order status and request validation.

### 8.7 Payments Module

Location: `src/modules/payments/`

**Purpose:** Handle payment workflows and Stripe integration.

| File | Responsibility |
|---|---|
| `payment.controller.ts` | Payment HTTP operations |
| `admin-payment.controller.ts` | Administrative payment operations |
| `stripe-webhook.controller.ts` | Stripe webhook request handling |
| `payment.model.ts` | Payment database model |
| `stripe-webhook-event.model.ts` | Stripe webhook event model |
| `payment.repository.ts` | Payment database operations |
| `stripe-webhook-event.repository.ts` | Webhook event persistence |
| `payment.route.ts` | Payment routes |
| `admin-payment.route.ts` | Administrative payment routes |
| `stripe-webhook.route.ts` | Stripe webhook routes |
| `stripe-checkout.service.ts` | Checkout creation logic |
| `stripe-checkout-verification.service.ts` | Checkout verification logic |
| `stripe-webhook.service.ts` | Webhook processing logic |
| `payment-status.ts` | Payment status definitions |
| `payment.constants.ts` | Payment constants |
| `webhook-event.constants.ts` | Webhook event constants |
| `payment.validation.ts` | Payment request validation |
| `payment.validation.test.ts` | Payment validation tests |
| `admin-payment.controller.test.ts` | Admin payment controller tests |

**Payment responsibilities:**

1. Process checkout-related requests.
2. Integrate with Stripe.
3. Verify checkout/payment results.
4. Handle Stripe webhook events.
5. Persist payment records.
6. Support administrative payment operations.

**Important:** Payment confirmation must be based on trusted backend verification, not merely a frontend success redirect.

### 8.8 Products Module

Location: `src/modules/products/`

**Purpose:** Manage marketplace product operations.

| File | Responsibility |
|---|---|
| `admin-product.controller.ts` | Administrative product operations |
| `public-product.controller.ts` | Public product request handling |
| `seller-product-upload.controller.ts` | Seller upload request handling |
| `seller-product.controller.ts` | Seller product operations |
| `product.model.ts` | Product database model |
| `product.repository.ts` | Product database operations |
| `admin-product.route.ts` | Admin product routes |
| `public-product.route.ts` | Public product routes |
| `seller-product-upload.route.ts` | Seller upload routes |
| `seller-product.route.ts` | Seller product routes |
| `admin-product.service.ts` | Admin product business logic |
| `product-storage.service.ts` | Product storage coordination |
| `product.service.ts` | Product business logic |
| `public-product-image.service.ts` | Public product image operations |
| `public-product.service.ts` | Public product retrieval logic |
| `public-product.service.test.ts` | Public product service tests |
| `seller-product-upload.service.ts` | Seller product upload logic |
| `seller-product-upload.service.test.ts` | Upload service tests |
| `product-status.ts` | Product status definitions |
| `product.constants.ts` | Product constants |
| `admin-product.validation.ts` | Admin product validation |
| `product.validation.ts` | Product request validation |
| `public-product.validation.ts` | Public product validation |
| `public-product.validation.test.ts` | Public validation tests |

**Product responsibilities:**

- Public product discovery.
- Seller product operations.
- Administrative product operations.
- Product upload and storage.
- Product image handling.
- Product request validation.
- Product status management.

### 8.9 Public Home Module

Location: `src/modules/public-home/`

**Purpose:** Provide backend data for public homepage content.

| File | Responsibility |
|---|---|
| `public-home.controller.ts` | Homepage request handling |
| `public-home.route.ts` | Public homepage routes |
| `public-home.service.ts` | Homepage data aggregation/business logic |

This module separates homepage data preparation from the frontend presentation.

### 8.10 Reviews Module

Location: `src/modules/reviews/`

**Purpose:** Manage marketplace reviews.

| File | Responsibility |
|---|---|
| `review.controller.ts` | Review HTTP operations |
| `review.model.ts` | Review database model |
| `review.repository.ts` | Review database operations |
| `review.route.ts` | Review route definitions |
| `review.service.ts` | Review business logic |
| `review-status.ts` | Review status definitions |
| `review.constants.ts` | Review constants |
| `review.validation.ts` | Review request validation |

### 8.11 Seller Applications Module

Location: `src/modules/seller-applications/`

**Purpose:** Handle seller onboarding applications.

| File | Responsibility |
|---|---|
| `seller-application.controller.ts` | Application request handling |
| `seller-application.model.ts` | Application database model |
| `seller-application.repository.ts` | Application persistence |
| `seller-application.route.ts` | Application routes |
| `seller-application.service.ts` | Application business logic |
| `seller-application-status.ts` | Application status definitions |
| `seller-application.validation.ts` | Application request validation |

This module handles the seller onboarding workflow, which is separate from identity verification.

### 8.12 Seller Verifications Module

Location: `src/modules/seller-verifications/`

**Purpose:** Provide a dedicated seller identity verification workflow.

| File | Responsibility |
|---|---|
| `admin-seller-verification.controller.ts` | Admin verification review |
| `seller-verification.controller.ts` | Seller verification requests |
| `seller-verification.model.ts` | Verification database model |
| `seller-verification.repository.ts` | Verification persistence |
| `admin-seller-verification.route.ts` | Admin verification routes |
| `seller-verification.route.ts` | Seller verification routes |
| `seller-verification.service.ts` | Verification business logic |
| `seller-verification.service.test.ts` | Verification service tests |
| `seller-verification.admin.service.test.ts` | Admin verification service tests |
| `seller-verification.types.ts` | Verification types |
| `seller-verification.validation.ts` | Verification validation |
| `seller-verification.validation.test.ts` | Validation tests |

#### Verification Lifecycle

```text
             NOT_SUBMITTED
                    │
                    ▼
                 PENDING
                /       \
               ▼         ▼
           APPROVED   REJECTED
                          │
                          ▼
                       REAPPLY
                          │
                          ▼
                       PENDING
```

#### Seller Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/seller-verifications` | Submit verification application |
| GET | `/api/seller-verifications/me` | Retrieve current seller verification |

#### Admin Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/admin/seller-verifications` | List verification applications |
| GET | `/api/admin/seller-verifications/:id` | Retrieve verification details |
| PATCH | `/api/admin/seller-verifications/:id/approve` | Approve verification |
| PATCH | `/api/admin/seller-verifications/:id/reject` | Reject verification |

#### Verification Rules

- Only authenticated sellers can submit applications.
- The seller identity is derived from the authenticated session.
- Duplicate pending applications are prevented.
- Approved applications cannot be resubmitted as new applications.
- Rejected applications can be submitted again.
- Only authorized administrators can review applications.
- Review transitions are protected against conflicting updates.
- Public verified status is based on approved verification records.

### 8.13 Users Module

Location: `src/modules/users/`

**Purpose:** Manage user profiles and administrative user operations.

| File | Responsibility |
|---|---|
| `user.controller.ts` | User HTTP operations |
| `user.model.ts` | User database model |
| `user.repository.ts` | User persistence |
| `user.route.ts` | User API routes |
| `admin-user.service.ts` | Administrative user business logic |
| `user-profile.service.ts` | User profile business logic |
| `roles.ts` | User role definitions |

The module separates profile-related operations from administrative user management.

---

## ◈ 09. SHARED STORAGE SERVICES

Location: `src/services/storage/`

| File | Responsibility |
|---|---|
| `storage.service.ts` | Storage operations |
| `storage.types.ts` | Storage-related types |
| `storage.errors.ts` | Storage-specific error handling |
| `upload-validation.ts` | Upload validation logic |
| `upload-validation.config.ts` | Upload validation configuration |
| `upload-validation.test.ts` | Upload validation tests |

The backend also contains a GridFS storage verification script:

```bash
npm run storage:verify
```

Storage operations are organized separately so that product-related modules can use shared storage functionality.

---

## ◈ 10. SHARED UTILITIES

Location: `src/utils/`

| File | Responsibility |
|---|---|
| `api-response.ts` | Shared API response utilities |
| `date-range.ts` | Date-range helper functions |
| `date-range.test.ts` | Date-range tests |

These utilities support consistent behavior across multiple backend modules.

---

## ◈ 11. ADMINISTRATIVE SCRIPTS & DATA TOOLS

Location: `src/scripts/`

| File | Responsibility |
|---|---|
| `bootstrap-admin.ts` | Administrative bootstrap operation |
| `bootstrap-admin-input.ts` | Bootstrap input handling |
| `bootstrap-admin-input.test.ts` | Bootstrap input tests |
| `seed-homepage-preview.ts` | Homepage preview data seeding |
| `replace-homepage-preview-thumbnails.ts` | Preview thumbnail replacement utility |
| `seed-pixelmart-test.ts` | Test data seeding |
| `verify-gridfs-storage.ts` | GridFS storage verification |

### Preview Assets

`src/scripts/assets/homepage-preview-thumbnails/` contains product preview image assets and SVG variants used by homepage preview-related scripts.

These assets include previews for:

- Agency website templates.
- Freelance pricing eBooks.
- Icon packs.
- Illustration sets.
- Marketing slide templates.
- Mobile app UI kits.
- Node API boilerplates.
- Pitch decks.
- Portfolio templates.
- React admin starters.
- UI dashboard kits.
- UX research eBooks.

**Important:** Seed scripts and administrative bootstrap tools should only be executed in the intended environment. Review their behavior and environment configuration before running them against production data.

---

## ◈ 12. DATABASE ARCHITECTURE

PixelMart uses MongoDB as its primary database and Mongoose for data modeling and persistence.

### Main Domain Models

| Model | Module | Purpose |
|---|---|---|
| User | Users | User records |
| Product | Products | Marketplace products |
| Category | Categories | Product categories |
| Order | Orders | Marketplace orders |
| Payment | Payments | Payment records |
| Stripe Webhook Event | Payments | Webhook event records |
| Review | Reviews | Product reviews |
| Seller Application | Seller Applications | Seller onboarding |
| Seller Verification | Seller Verifications | Seller verification |
| Admin Audit | Admin Audit | Administrative activity |
| AI Conversation | AI | AI conversation records |

### Database Design Principles

- Keep data models organized by business module.
- Use repositories to isolate database operations.
- Keep business rules in services.
- Validate external input before persistence.
- Use indexes where query patterns require them.
- Protect sensitive user and payment information.

---

## ◈ 13. AUTHENTICATION & AUTHORIZATION

Authentication and access control are enforced by backend configuration and middleware.

### Main Components

- Better Auth configuration.
- Better Auth session middleware.
- Authentication middleware.
- Authorization middleware.
- Active account status checks.
- User role definitions.
- Authentication-related utilities.

### Application Roles

| Role | General Responsibility |
|---|---|
| BUYER | Marketplace customer |
| SELLER | Marketplace creator and seller |
| ADMIN | Marketplace administrator |

### Security Rules

- Do not trust role values submitted by the client.
- Derive the acting user from the verified authentication context.
- Check authorization on protected operations.
- Enforce resource ownership where required.
- Prevent blocked/inactive accounts from protected activities.
- Keep administrative operations restricted to authorized administrators.

Frontend role-aware navigation is not a replacement for backend authorization.

---

## ◈ 14. PAYMENT & STRIPE INTEGRATION

PixelMart uses Stripe-related configuration and dedicated payment modules.

### Payment Components

```text
payments/
│
├── controllers/
│   ├── payment.controller.ts
│   ├── admin-payment.controller.ts
│   └── stripe-webhook.controller.ts
│
├── models/
│   ├── payment.model.ts
│   └── stripe-webhook-event.model.ts
│
├── repositories/
│   ├── payment.repository.ts
│   └── stripe-webhook-event.repository.ts
│
├── routes/
│   ├── payment.route.ts
│   ├── admin-payment.route.ts
│   └── stripe-webhook.route.ts
│
└── services/
    ├── stripe-checkout.service.ts
    ├── stripe-checkout-verification.service.ts
    └── stripe-webhook.service.ts
```

### Payment Workflow Overview

```text
           BUYER CHECKOUT
                  │
                  ▼
          BACKEND CHECKOUT
                  │
                  ▼
           STRIPE INTEGRATION
                  │
                  ▼
          PAYMENT PROCESSING
                  │
                  ▼
          VERIFIED PAYMENT EVENT
                  │
                  ▼
          WEBHOOK / VERIFICATION
                  │
                  ▼
           DATABASE UPDATE
                  │
                  ▼
           ORDER AVAILABILITY
```

This is a conceptual overview. The exact order/payment state transitions are implemented by the payment and order services.

### Payment Security

- Keep Stripe secret credentials on the server.
- Validate webhook signatures using the configured Stripe integration.
- Do not trust frontend success messages as payment proof.
- Verify payment state on the backend.
- Protect administrative payment operations.

Use Stripe test credentials for development and testing.

---

## ◈ 15. API ORGANIZATION

The backend organizes its routes by feature rather than placing every endpoint in one large route file.

### Route Modules

| Module | Route Files |
|---|---|
| Authentication | `auth.route.ts` |
| AI | `ai.route.ts` |
| Categories | `category.route.ts`, `seller-category.route.ts` |
| Dashboard | `dashboard.route.ts`, `seller-analytics.route.ts`, `seller-earnings.route.ts` |
| Orders | `admin-order.route.ts`, `buyer-order.route.ts`, `seller-order.route.ts` |
| Payments | `payment.route.ts`, `admin-payment.route.ts`, `stripe-webhook.route.ts` |
| Products | `admin-product.route.ts`, `public-product.route.ts`, `seller-product.route.ts`, `seller-product-upload.route.ts` |
| Public Homepage | `public-home.route.ts` |
| Reviews | `review.route.ts` |
| Seller Applications | `seller-application.route.ts` |
| Seller Verification | `seller-verification.route.ts`, `admin-seller-verification.route.ts` |
| Users | `user.route.ts` |

### API Versioning

The exact URL prefixes and complete HTTP endpoint list must be read from the route registration files and individual route definitions.

The route filenames alone do not establish every final API URL.

The confirmed seller verification endpoints are documented in Section 8.12.

---

## ◈ 16. VALIDATION & ERROR HANDLING

PixelMart uses Zod for request validation.

### Validation Responsibilities

- Validate request bodies.
- Validate supported fields.
- Reject invalid input.
- Protect sensitive server-controlled fields.
- Keep validation schemas close to their business modules.

### Error Handling

The middleware layer includes:

- Centralized global error handling.
- Not-found handling.
- Request validation.
- Authentication and authorization checks.
- Database connection handling.

The goal is to keep HTTP error handling consistent and business services focused on their actual responsibilities.

---

## ◈ 17. AUTOMATED TESTING

The project includes automated tests alongside application modules.

### Test Framework

The package scripts use Node.js's built-in test runner with `tsx`:

```bash
node --import tsx --test "src/**/*.test.ts"
```

### Run All Tests

```bash
npm test
```

### Test Coverage Areas Visible in the Project

- Database safety.
- Database connection.
- Authentication session middleware.
- Global error handling.
- Admin audit repository and service.
- Seller finance helpers.
- Seller order services and validation.
- Payment validation.
- Admin payment controller.
- Product upload service.
- Public product validation and services.
- Seller verification services.
- Seller verification administration.
- Storage upload validation.
- Date-range utilities.
- Administrative bootstrap input.

Tests are maintained close to the modules they verify.

---

## ◈ 18. TECHNOLOGY & DEPENDENCIES

### Runtime Dependencies

| Package | Purpose |
|---|---|
| `express` | HTTP server and routing |
| `mongoose` | MongoDB object modeling |
| `mongodb` | MongoDB driver |
| `better-auth` | Authentication framework |
| `@better-auth/mongo-adapter` | MongoDB adapter for Better Auth |
| `bcryptjs` | Password hashing utility |
| `jsonwebtoken` | JWT utilities |
| `cors` | Cross-origin request handling |
| `dotenv` | Environment variable loading |
| `stripe` | Payment integration |
| `zod` | Schema validation |

### Development Dependencies

| Package | Purpose |
|---|---|
| `typescript` | TypeScript compiler |
| `tsx` | TypeScript execution and development watch |
| `@types/node` | Node.js type definitions |
| `@types/express` | Express type definitions |
| `@types/cors` | CORS type definitions |
| `@types/jsonwebtoken` | JWT type definitions |

---

## ◈ 19. LOCAL DEVELOPMENT SETUP

### Prerequisites

Install:

- Node.js
- npm
- Git
- MongoDB database access
- Stripe test account credentials for payment development

### Step 1 — Clone Repository

```bash
git clone https://github.com/Atik-Hassan-Abddula/PixelMart-Server.git
```

### Step 2 — Navigate to the Project

```bash
cd PixelMart-Server
```

### Step 3 — Install Dependencies

```bash
npm install
```

### Step 4 — Configure Environment Variables

Create a private `.env` file in the backend project root.

The exact environment variable names should be taken from `src/config/env.ts`, `src/config/auth.ts`, `src/config/db.ts`, and `src/config/stripe.ts`.

Example configuration categories:

```env
NODE_ENV=development
PORT=5000

MONGODB_URI=your_mongodb_connection_string

BETTER_AUTH_SECRET=your_auth_secret
BETTER_AUTH_URL=your_auth_url

CLIENT_URL=your_frontend_url

STRIPE_SECRET_KEY=your_stripe_test_secret
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret
```

> This is an illustrative configuration template, not a verified complete list of the application's environment variables. Confirm the exact variable names and requirements in the source code before starting the server.

**Never commit `.env` or expose database credentials, authentication secrets, Stripe keys, or webhook secrets.**

### Step 5 — Start Development Server

```bash
npm run dev
```

---

## ◈ 20. AVAILABLE NPM COMMANDS

These commands are taken from the supplied backend `package.json`.

| Command | Description |
|---|---|
| `npm run dev` | Start development server with file watching |
| `npm run dev:test` | Start server in test database mode |
| `npm run build` | Compile TypeScript |
| `npm run start` | Start compiled production server |
| `npm run start:test` | Start compiled server in test database mode |
| `npm run typecheck` | Run TypeScript without emitting output |
| `npm test` | Run automated tests |
| `npm run seed:test` | Run test data seeding in test database mode |
| `npm run bootstrap:admin` | Run administrative bootstrap script |
| `npm run storage:verify` | Verify GridFS storage |

### Development

```bash
npm run dev
```

### Type Checking

```bash
npm run typecheck
```

### Build

```bash
npm run build
```

### Run Tests

```bash
npm test
```

### Production Start

```bash
npm run start
```

---

## ◈ 21. TEST DATABASE SAFETY

The project defines dedicated test-mode commands.

```bash
npm run dev:test
```

```bash
npm run seed:test
```

```bash
npm run start:test
```

These commands set:

```env
PIXELMART_DB_MODE=test
```

The test database configuration should be verified before running any test or seed operation.

**Never run test seeding or database cleanup against production data.**

---

## ◈ 22. ENVIRONMENT & SECRET MANAGEMENT

The backend handles sensitive configuration.

Examples of secret categories:

- MongoDB connection credentials.
- Better Auth secret.
- Stripe secret key.
- Stripe webhook signing secret.
- Other private integration credentials.

### Security Requirements

1. Store secrets in private environment configuration.
2. Never publish secrets in GitHub.
3. Never expose server-only credentials to the browser.
4. Use separate development, test, and production configurations.
5. Rotate credentials if they are accidentally exposed.
6. Use restricted database credentials where possible.

---

## ◈ 23. DEPLOYMENT

PixelMart Server is deployed independently from the frontend.

### Production Backend

https://pixelmart-server-orpin.vercel.app

### Deployment Considerations

- Configure all required environment variables.
- Configure the production MongoDB connection.
- Configure Better Auth production URLs and trusted origins.
- Configure frontend/backend CORS correctly.
- Configure Stripe production or test credentials according to the intended environment.
- Configure Stripe webhook URL and signing secret.
- Confirm the TypeScript build succeeds.
- Test protected API operations.
- Confirm the production frontend can communicate with the API.

### Production Architecture

```text
             PIXELMART CLIENT
                    │
                    │ HTTPS API REQUESTS
                    ▼
             PIXELMART SERVER
                    │
          ┌─────────┼─────────┐
          │         │         │
          ▼         ▼         ▼
       MongoDB    Stripe   AI Services
          │         │         │
          └─────────┼─────────┘
                    │
                    ▼
             API RESPONSES
                    │
                    ▼
             PIXELMART CLIENT
```

The AI provider and other external integrations are configured through the backend application rather than exposed directly to the browser.

---

## ◈ 24. CONNECTED PROJECTS

PixelMart is maintained as two independent repositories.

| Project | Resource |
|---|---|
| Frontend Repository | [PixelMart Client](https://github.com/Atik-Hassan-Abddula/PixelMart-Client) |
| Backend Repository | [PixelMart Server](https://github.com/Atik-Hassan-Abddula/PixelMart-Server) |
| Live Website | [PixelMart](https://pixel-client-jade.vercel.app) |
| Production API | [PixelMart Server API](https://pixelmart-server-orpin.vercel.app) |

---

## ◈ 25. ENGINEERING PRINCIPLES

PixelMart Server follows these engineering principles:

**Modularity**

Each business domain is organized into its own module.

**Separation of Concerns**

Controllers, services, repositories, and models have distinct responsibilities.

**Backend Security**

Protected operations are validated and authorized on the server.

**Data Integrity**

Request validation and controlled database operations help protect marketplace data.

**Testability**

Business modules and infrastructure behavior have dedicated automated tests.

**Maintainability**

Shared utilities and services reduce unnecessary duplication.

**Independent Deployment**

The backend can be developed and deployed independently from the frontend.

---

## ✦ 26. THE ENGINEERING VISION

> A powerful digital marketplace needs more than an interface. It needs a secure, reliable, and well-structured foundation.

PixelMart Server provides that foundation through modular architecture, dedicated marketplace services, secure authentication, payment processing, persistent data management, and administrative workflows.

<p align="center">
  <strong>PIXELMART SERVER</strong>
  <br/>
  <sub>Engineering the foundation of digital commerce.</sub>
</p>

<p align="center">
  <a href="https://pixel-client-jade.vercel.app">Visit PixelMart</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Atik-Hassan-Abddula/PixelMart-Server">Explore the Backend Repository</a>
</p>
