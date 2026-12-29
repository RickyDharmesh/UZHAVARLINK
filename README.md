# Uzhavar Link

Uzhavar Link is a bilingual React storefront with a Spring Boot REST API and MySQL database. The storefront source is in the project-root `src/` folder.

## Run the connected website locally

Use a normal PowerShell terminal in VS Code (Administrator is not needed). Start Docker Desktop first.

Terminal 1 — start MySQL from the project root:

```powershell
docker compose up -d --wait mysql
docker compose ps
```

Wait until the `mysql` service is healthy.

Terminal 2 — start Spring Boot from the project root:

```powershell
mvn.cmd -f backend/pom.xml spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Terminal 3 — start React from the project root:

```powershell
npm.cmd run dev
```

Open the Vite URL shown in the terminal, normally `http://127.0.0.1:5174`. The backend runs at `http://localhost:8080`; the API documentation is at `http://localhost:8080/swagger-ui.html`.

## Backend package structure

Java source is under `backend/src/main/java/com/uzhavarlink/`:

```text
controller/   REST endpoints
dto/          API request and response models
 entity/      database entities
 exception/   API errors and centralized error handling
 repository/  database access
 service/     business logic and supporting security/configuration
```

`UzhavarLinkApplication.java` is the Spring Boot entry point beside those packages. Flyway migrations are in `backend/src/main/resources/db/migration/`.

## Current data connection

Check http://localhost:8080/actuator/health for status UP before signing in. MySQL uses host port 3308. Keep both Spring Boot and Vite terminals open. The dev profile creates the demo accounts and Flyway updates the database automatically.

Connected accounts use Spring Boot and MySQL for listings, stock, carts, pickup orders, contact history and offers. The storefront refreshes activity after changes and every 10 seconds. If the API is offline, demo sign-in fails with a connection message. Older local preview records remain in the original browser.

To negotiate, select Make an offer on the crop page. The other party can accept, decline or counter in My account or Farmer portal. Acceptance creates a pickup order at the agreed price. The farmer confirms the pickup and marks it ready. Reports still apply only in the current browser.

## Checkout and payments

Open the order in My account after the farmer confirms pickup. Choose UPI or card and review the amount before paying. Customers can also pay in person. Once the order is ready, the farmer can record an in-person payment after receiving it. The order displays the payment method, reference and time for both parties. Each cart item creates its own order.

The dev profile uses simulated payments when no Razorpay settings are present. Test receipts clearly identify the simulation. The dev profile accepts only test keys. Outside dev, online checkout stays disabled until Razorpay is configured.

For Razorpay Standard Checkout, configure these environment variables on the Spring Boot server only.

- `RAZORPAY_KEY_ID` for the merchant account.
- `RAZORPAY_KEY_SECRET` for the matching key.
- `RAZORPAY_WEBHOOK_SECRET` for webhook verification.

Enable UPI and cards and automatic capture in Razorpay. Set the webhook to the public HTTPS API URL ending in `/api/payments/webhook` and subscribe to `payment.captured`. Restart Spring Boot. The server uses the stored order total and verifies the gateway response or signed webhook before recording payment. Use a separate production database and a non-dev profile for live payments. Keep secrets out of frontend files and version control.

See [Razorpay Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhook validation](https://razorpay.com/docs/webhooks/validate-test/).

## Firebase phone sign-in

Firebase Phone sign-in must be enabled for the project, India must be allowed in the SMS region policy, and the web origin must be authorized. On Firebase Hosting the frontend can read the public web configuration automatically. On another host, copy `.env.example` to `.env.local`, enter the public Firebase web app values, and set `VITE_API_BASE_URL` to the deployed Spring API URL before building.

The rebuilt Android package is `android-apk/UzhavarLink.apk`. A phone cannot reach a development PC's API at `localhost`; use the PC's LAN address for same-network development, or a deployed HTTPS API for normal use. Never put Firebase service-account credentials or private keys in the frontend.

## Production build

From the project root:

```powershell
npm.cmd run build
```

Vite writes the static site to `dist/`. Configure `VITE_API_BASE_URL` for the target backend before building a production web or Android package.

## Farmer delivery

New orders and offers require a customer delivery address and a 10-digit Indian mobile number. These details are saved to MySQL and carried through counteroffers into the order. Farmers progress orders through confirmation, preparation, out for delivery and delivered. Delivery is included in the listed total. Harvest month and customer pickup controls have been removed. Historical records are preserved and may show no delivery address. Presentation payments remain simulated.
