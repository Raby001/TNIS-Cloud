# Proposal and Architecture Design

- **Team:** Team 7
- **App name:** Telecom Network Inventory System (TNIS)
- **Team repository URL:** https://github.com/Raby001/TNIS-Cloud.git
- **Report written by:** HAN Raby
- **Date:** 23 December 2026

## 1. The problem and the users

Telecom network engineers and field technicians at Telecom Cambodia manage hundreds of physical infrastructure assets—including sites, poles, manholes, handholes, OCCs, LCPs, NAPs, ONUs, splice closures, and fiber optic cables—along with field photos and connectivity records. Today, running TNIS only on a local machine prevents field staff and office planners from sharing a single up-to-date spatial inventory, creates a single point of failure, and forces manual checking of uploaded asset photos. Deploying TNIS on AWS provides high availability across two Availability Zones behind a load balancer, centralized PostgreSQL/PostGIS geospatial storage, durable S3 object storage for the web interface and asset images, and serverless event-driven photo validation without overloading the API servers.

## 2. Features

### Minimum features (we commit to these)

| # | User story | How we will show it works in the demo |
|---|---|---|
| 1 | As a network engineer, I want to log in and view telecom assets and fiber routes on an interactive map so that I can inspect network coverage and asset status in real time. | Open the TNIS web app via `team7-cdn`, sign in with JWT credentials, load the MapLibre map page, and inspect assets (sites, poles, manholes, cables) fetched from `team7-alb` → `team7-api-a`/`team7-api-b` → `team7-db`. |
| 2 | As a network engineer, I want to create and update network assets (such as poles, splice closures, or sites) with coordinates and lifecycle status so that the inventory stays accurate across the team. | Submit a new asset through the Asset page form, confirm the POST/PATCH request succeeds through `team7-alb`, reload the page, and verify the new record persists in `team7-db` and appears on the map. |
| 3 | As a field technician, I want to upload a photo for an infrastructure asset and have it validated automatically so that only valid JPG/PNG images under 5 MB are kept in storage. | Upload a valid JPG/PNG (< 5 MB) and an invalid file (PDF or > 5 MB) to `incoming/asset-images/` in `team7-uploads`; show `team7-check-image` moving the valid image to `photos/asset-images/`, moving the invalid file to `rejected/asset-images/`, and recording both decisions in `team7-logs`. |
| 4 | As a system administrator, I want to manage user accounts/roles and review audit logs so that inventory changes are controlled and traceable. | Log in as admin, open the Users & Roles and System Logs pages, and show that the create/update action from Story 2 was recorded in the audit log stored in `team7-db`. |

### Stretch goals (only after the minimum works)

- Add a second S3-triggered Lambda (`team7-check-attachment` / `team7-clean-image`) to validate site attachments and automatically remove thumbnails when an asset photo is deleted.
- Add automated CloudWatch alarms and an Auto Scaling Group across `team7-app-a` and `team7-app-b` for the NestJS API instances.
- Support fiber core connectivity tracing reports and Excel/GeoJSON export from the deployed cloud backend.

## 3. Architecture

<!-- Required: replace YOUR_ARCHBOARD_SHARE_URL with the link from Share > Create read-only link > Copy link. Keep both lines below. -->
[Explore the architecture in Archboard](https://archboard.rathpisey.site/share/v8sD_3f3LY0RAOg3YYME2Q)

![Architecture diagram](../architecture/architecture.svg)

### How a request moves through it

Following User Story 1 (viewing telecom assets on the interactive map) and User Story 3 (uploading an asset photo):

1. The engineer's browser sends an HTTPS request (`HTTPS web app`) to `team7-cdn` (CloudFront), which fetches the built Vue 3 + MapLibre SPA (`Vue SPA`) from `team7-web` (S3) and loads the interface.
2. After login, the browser sends an authenticated `HTTPS /api` request (e.g., `GET /map` or `GET /assets`) to `team7-alb` (Application Load Balancer) inside `team7-vpc`.
3. `team7-alb` forwards the request to one of the healthy NestJS API instances—`team7-api-a` in `team7-app-a` (`us-east-1a`) or `team7-api-b` in `team7-app-b` (`us-east-1b`).
4. The NestJS instance runs a spatial query (`SQL / PostGIS`) against `team7-db` (RDS PostgreSQL with PostGIS in `team7-app-a`) and returns the GeoJSON/asset records through `team7-alb`.
5. The engineer sees the telecom sites, assets, and fiber cable routes rendered on the interactive map.

**Event flow.** When an engineer or API instance (`team7-api-a` or `team7-api-b`) uploads an asset photo to `incoming/asset-images/` in `team7-uploads` (S3), an `S3 ObjectCreated` event asynchronously triggers the Lambda function `team7-check-image`, which validates that the file extension is `.jpg`, `.jpeg`, or `.png` and the size is at most 5 MB, copies valid files to `photos/asset-images/` or invalid files to `rejected/asset-images/`, deletes the original incoming object, and writes the validation result to `team7-logs` (CloudWatch Logs).

### Design decisions

| Decision | Why | What we give up |
|---|---|---|
| Two Availability Zones (`us-east-1a` and `us-east-1b`) | Running `team7-api-a` and `team7-api-b` in separate private subnets behind `team7-alb` keeps the TNIS API online if one AZ or EC2 instance fails. | Higher compute cost (two EC2 instances instead of one) and extra deployment effort to keep both instances in sync. |
| Database choice and access (Single-AZ RDS PostgreSQL + PostGIS in private subnet `team7-app-a`) | TNIS relies heavily on relational foreign keys, TypeORM migrations, audit triggers, and PostGIS spatial queries (`POINT`/`LINESTRING` geometries) that NoSQL databases like DynamoDB do not natively support. Placing `team7-db` in a private subnet blocks direct internet access. | Choosing Single-AZ instead of Multi-AZ saves ~50% on RDS cost to fit the 50 USD Learner Lab budget, but means a full outage of `us-east-1a` interrupts database access until RDS recovers. |
| Static SPA on S3 + CloudFront (`team7-web` + `team7-cdn`) separate from EC2 API | Offloading static HTML/JS/CSS and MapLibre assets to S3 and CloudFront reduces CPU/memory load on the `t3.micro` EC2 API servers and speeds up page loads. | Requires configuring CORS and API base URLs properly between the frontend origin and `team7-alb`, and depends on CloudFront being permitted in Learner Lab (fallback: S3 static website hosting). |
| Async S3 → Lambda (`team7-check-image`) for image validation | Validating uploads asynchronously in Lambda scales automatically, avoids blocking NestJS HTTP threads on EC2, and costs nearly 0 USD under low demo volume. | Validation is eventually consistent rather than synchronous inside the HTTP upload response, so the UI must handle pending/rejected photo states. |

### If one Availability Zone fails

If `us-east-1b` fails, `team7-api-b` stops serving traffic, while `team7-alb` automatically routes all API requests to `team7-api-a` and `team7-db` in `us-east-1a`, so the entire TNIS app continues operating normally. If `us-east-1a` fails, `team7-api-a` and `team7-db` (Single-AZ) stop working; however, the static frontend (`team7-cdn` + `team7-web`), `team7-alb`, `team7-api-b` in `us-east-1b`, `team7-uploads`, `team7-check-image`, and `team7-logs` all keep running (with database-backed endpoints returning errors until RDS is restored or switched to Multi-AZ).

## 4. AWS services

| Service | Block name(s) in the diagram | What it does in our app | Why this service (one line) |
|---|---|---|---|
| Amazon CloudFront | `team7-cdn` | Serves the Vue 3 SPA over HTTPS with edge caching | Low-latency HTTPS delivery for static frontend assets without loading EC2 |
| Amazon S3 | `team7-web`, `team7-uploads` | Hosts the static frontend build (`team7-web`) and stores incoming/accepted/rejected asset photos (`team7-uploads`) | Durable, inexpensive object storage with native event triggers for Lambda |
| Amazon VPC | `team7-vpc`, `team7-public-a/b`, `team7-app-a/b` | Isolates the ALB, EC2 API instances, and RDS database across public and private subnets in two AZs | Enforces network segmentation so EC2 and RDS are not directly exposed to the public internet |
| Elastic Load Balancing (ALB) | `team7-alb` | Terminates client API traffic and distributes `/api` requests across `team7-api-a` and `team7-api-b` with health checks | Provides a single API endpoint and automatic failover between Availability Zones |
| Amazon EC2 | `team7-api-a`, `team7-api-b` | Runs the NestJS + TypeORM backend API in private subnets across two AZs | Flexible Linux compute (`t3.micro`) that runs the existing Node.js/NestJS backend unchanged |
| Amazon RDS for PostgreSQL | `team7-db` | Stores telecom assets, PostGIS spatial geometries, fiber connectivity, users/roles, and audit logs | Managed PostgreSQL with built-in PostGIS extension support and automated backups |
| AWS Lambda | `team7-check-image` | Triggered by S3 `ObjectCreated` on `incoming/asset-images/` to validate image extension and size (≤ 5 MB) and route objects | Serverless pay-per-request execution that decouples file validation from the EC2 API |
| Amazon CloudWatch Logs | `team7-logs` | Stores structured execution logs from `team7-check-image` (accepted/rejected keys and sizes) | Built-in observability and audit trail for Lambda executions with zero server setup |

## 5. Cost estimate

Make the estimate in the AWS Pricing Calculator (Lab 8) for **one month** of the demo setup, in `us-east-1`.

- **Shared link to the estimate:** https://calculator.aws/#/estimate?id=74508361a5d5adcc71a0811d0f06b84b415265ea
- **Monthly total (USD):** 97.87 USD
- **The three most expensive items:**

| Item | Settings | Monthly cost (USD) |
|---|---|---|
| Amazon RDS for PostgreSQL (`team7-db`) | 1 × `db.t3.micro`, Single-AZ, On-Demand, 100% utilized (730 hrs/month), 20 GB gp3 storage (with default RDS Proxy / Database Insights options enabled in the calculator) | 55.59 |
| Application Load Balancer (`team7-alb`) | 1 ALB in `us-east-1`, 1 GB/hr processed bytes, 5 new conn/s, 60 s duration, 5 req/s, 5 rule evaluations/req | 22.27 |
| Amazon EC2 (`team7-api-a`, `team7-api-b`) | 2 × `t3.micro`, Linux, Shared Instances, On-Demand, 100% utilized (730 hrs/month), 20 GB gp3 EBS each | 18.38 |

*(Remaining services in the estimate: Amazon CloudFront 10 GB out + 100,000 HTTPS requests = 0.95 USD/month; Amazon CloudWatch Logs 1 GB ingested + 1 month storage = 0.50 USD/month; Amazon S3 Standard 5 GB + 10,000 PUT / 50,000 GET requests = 0.18 USD/month; AWS Lambda 5,000 requests at 128 MB / 500 ms = 0.00 USD/month under Free Tier.)*

![Pricing Calculator estimate summary](images/01-cost-estimate.png)

Each Learner Lab account has 50 USD. Running the full demo stack 24/7 for a month (97.87 USD) would exceed the 50 USD credit, so at the end of every lab session we must **stop** both EC2 instances (`team7-api-a`, `team7-api-b`), **stop** the RDS PostgreSQL instance (`team7-db`, and disable optional add-ons like RDS Proxy and Database Insights when provisioning), and **delete** the Application Load Balancer (`team7-alb`)—plus any NAT Gateway if created—since ALBs bill hourly even with zero traffic. S3 buckets, CloudFront, Lambda, and CloudWatch Logs cost pennies when idle and can remain deployed between sessions.

## 6. Team and roles

| Member | Student ID | Role | Owns in the diagram | Backup for |
|---|---|---|---|---|
| HENG Oulong | `e20221390` | Infrastructure | `team7-vpc`, subnets (`team7-public-a/b`, `team7-app-a/b`), `team7-alb`, `team7-api-a/b` | Backend |
| HAN Raby | `e20220580` | Backend | NestJS API on `team7-api-a/b`, `team7-db`, `team7-uploads`, `team7-check-image`, `team7-logs` | Infrastructure |
| CHEA Chanminea | `e20220335` | Frontend | Vue 3 + MapLibre SPA (`team7-web`, `team7-cdn`), API integration | Quality and documents |
| HUN Lyhorng | `e20220188` | Testing & Cloud Ops | AWS Pricing Calculator, S3/Lambda testing, failover verification | Frontend |
| LO Bunleang | `e20220722` | Quality and documents | `docs/architecture/architecture.svg`, `README.md`, this proposal report, PR reviews | Testing & Cloud Ops |

## 7. Risks

| Risk | What we will do if it happens |
|---|---|
| AWS Academy Learner Lab blocks or restricts CloudFront (`team7-cdn`) or custom IAM roles | Serve the static Vue 3 build directly from `team7-web` (S3 static website hosting) or behind `team7-alb`, and reuse the pre-provisioned `LabRole` for EC2 and Lambda as we already verified in Lab 7. |
| Leaving EC2, RDS, or ALB running overnight drains the 50 USD Learner Lab budget | Assign one member per lab session to verify EC2 and RDS are stopped and the ALB is deleted before closing the lab; track remaining credit weekly. |
| Private subnets (`team7-app-a`, `team7-app-b`) cannot reach S3 or `npm` without a NAT Gateway (which costs ~32 USD/mo) | Use a free **S3 VPC Gateway Endpoint** so EC2 instances upload to `team7-uploads` without a NAT Gateway, and pre-build/bake dependencies on an AMI or temporarily attach public access only during initial setup. |
| PostGIS extension or TypeORM migrations fail on RDS PostgreSQL | Test `npm run migration:run` and `npm run seed` early on a `db.t3.micro` PostgreSQL 16 RDS instance and confirm `CREATE EXTENSION postgis` succeeds with the RDS master user before integrating the frontend. |
| Only one member knows the full TNIS codebase or AWS deployment steps | Pair-deploy during Milestones 2–3, document exact setup commands in `README.md`, and assign a backup owner for every role in Section 6. |

## 8. Plan until the next milestone

| Task | Owner | Done when | Due |
|---|---|---|---|
| Finalize Archboard SVG, AWS Pricing Calculator screenshot, and merge `proposal` PR | LO Bunleang & HAN Raby | Course site **Check the repository** shows every Task 1 file as **Ready** and leader submits | `2026/12/29` |
| Provision `team7-vpc`, public/private subnets across 2 AZs, security groups, and `team7-alb` | HENG Oulong | VPC, subnets, route tables, S3 Gateway Endpoint, and ALB health check endpoint are live in `us-east-1` | `2026/12/29` |
| Provision `team7-db` (RDS PostgreSQL + PostGIS) and run TypeORM migrations + seed | HAN Raby | `migration:run` and `seed` complete cleanly on `team7-db` from an EC2 instance inside `team7-vpc` | `2026/12/29` |
| Deploy NestJS API on `team7-api-a` and `team7-api-b` behind `team7-alb` and connect S3 upload prefix | HAN Raby & HENG Oulong | `GET /assets` and `GET /map` return 200 through `team7-alb` even when one EC2 instance is stopped | `2026/12/29` |
| Build Vue 3 SPA, deploy to `team7-web` (+ `team7-cdn`), and run end-to-end demo tests | CHEA Chanminea & HUN Lyhorng | All 4 minimum user stories pass end-to-end from a browser and CloudWatch logs confirm `team7-check-image` execution | `2026/12/29` |
