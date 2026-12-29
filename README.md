# Uzhavar Link

**A farmer and consumer marketplace with English and Tamil support.**

Uzhavar Link lets farmers publish dry produce, set their own prices and negotiate with customers. Customers order products using a delivery address and phone number. Farmers transport the goods and update delivery progress.

The project includes a React website, a Spring Boot REST API, MySQL migrations and an Android application source folder.

> The current presentation uses simulated payments. Firebase phone OTP and automatic verification of direct UPI QR payments still need further work.

## Features

### Farmer portal

- Publish product listings with a photo, price per kilogram, stock, farm location, PIN code, variety and grade.
- Maintain product availability and stock.
- Accept, decline or counter customer offers.
- View the delivery address and customer phone number for an order.
- Confirm orders and update preparation and delivery status.
- View shared order and payment records.

### Consumer portal

- Browse published listings by category.
- Search by crop, location or PIN code and sort products by price.
- Buy at the listed price or negotiate through offers and counteroffers.
- Add products to a cart and review quantities.
- Enter a delivery address and a valid 10-digit Indian mobile number.
- Track order progress and view payment details.

### Interface and validation

- English and Tamil labels.
- Responsive layouts for phones and computers.
- Separate farmer and consumer portals.
- Required form fields and validated email, phone and numeric inputs.
- Phone entry accepts exactly 10 digits, starting with 6, 7, 8 or 9.
- Crop guide with product images and preparation or usage information.

## Product catalog

| Group | Catalog entries |
| --- | ---: |
| Millets | 9 |
| Fibre crops | 10 |
| Dry nuts | 11 |
| Dry fruits | 6 |
| Pulses | 9 |

These five groups contain **45 products**. Paddy and wheat are also supported. The paddy form includes **40 named rice varieties** in English and Tamil.

Catalog entries become market listings when a farmer publishes a product. Some default product images are AI-generated illustrations. Farmers can supply their own product photographs. See [asset credits](ASSET-CREDITS.md).

## Technology

| Technology | Purpose |
| --- | --- |
| React and TypeScript | Website components, state and form handling |
| Bootstrap and CSS | Responsive layouts and visual styling |
| Vite | Frontend development server and production build |
| Java and Spring Boot | REST API and business logic |
| Spring Security and JWT | Authenticated access and role checks |
| MySQL 8.4 | Listings, offers, carts, orders and payment records |
| JDBC and Spring Data JPA | Database access and mapped entities |
| Flyway | Versioned database migrations |
| Firebase Authentication | Email and phone identity integration |
| Razorpay integration | Backend gateway order and payment verification support |
| Docker Compose | Local MySQL environment |
| Maven | Backend dependencies and build |
| Android Java and Gradle | Android application source and packaging |

Node.js runs the frontend tooling. The application backend runs on Spring Boot.

## Local setup

Use a normal PowerShell terminal in VS Code. Administrator access is generally unnecessary.

### Requirements

- Git
- Node.js 22.12 or newer in the 22.x release line, with npm
- JDK 21 or newer
- Apache Maven 3.9 or newer
- Docker Desktop with its engine running

### 1. Clone and install

```powershell
git clone https://github.com/RickyDharmesh/UZHAVARLINK.git
Set-Location UZHAVARLINK
npm.cmd ci
```

Run the remaining commands from the cloned project root. If you are using the existing local project, open its `uzhavarlink-2` folder instead.

### 2. Start MySQL

```powershell
docker compose up -d --wait mysql
docker compose ps
```

Wait for the MySQL container to become healthy. The host port is **3308**.

### 3. Start Spring Boot

In a second terminal, run:

```powershell
mvn.cmd -f backend/pom.xml spring-boot:run "-Dspring-boot.run.profiles=dev"
```

This development command enables simulated payments when no Razorpay environment variables are set. Flyway applies database migrations automatically. The development profile initializes the demo accounts.

After Maven has downloaded the required dependencies, the presentation launcher can use the local Maven cache:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-presentation.ps1
```

The presentation launcher clears Razorpay settings for its process and enables simulated payments. If Maven reports missing cached artifacts, run the first Maven command with internet access, then retry the launcher.

### 4. Start the website

In a third terminal, run:

```powershell
npm.cmd run dev
```

Open **http://127.0.0.1:5174/**.

Keep the backend and frontend running while using the website.

| Service | Local address |
| --- | --- |
| Website | http://127.0.0.1:5174/ |
| Backend | http://localhost:8080/ |
| Health check | http://localhost:8080/actuator/health |
| API documentation | http://localhost:8080/swagger-ui.html |

## Demo accounts

Select **Use email instead** on the login page.

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| Farmer | K. Selvi | `farmer@uzhavarlink.test` | `ricky` |
| Consumer | Arun | `customer@uzhavarlink.test` | `ricky` |

These accounts are for local development and presentations. Use separate credentials and configuration for a public deployment.

## Order and delivery workflow

1. The farmer publishes a product and sets its selling price.
2. The consumer buys at that price or submits an offer.
3. Either party can respond to a negotiation with an acceptance, rejection or counteroffer.
4. The consumer supplies a delivery address and phone number. Negotiations retain these details when they become orders.
5. The farmer confirms the order and prepares the goods.
6. The farmer starts delivery and marks the goods delivered.

Delivery status follows this sequence:

```text
Awaiting farmer confirmation
    Confirmed
    Preparing
    Out for delivery
    Delivered
```

The farmer transports the goods to the consumer. Delivery is included in the displayed order total. Each cart item creates a separate order.

Orders and offers refresh after changes and approximately every 10 seconds. Older historical orders may have no delivery address. The interface no longer includes customer pickup controls or harvest month.

## Two-tab presentation

Sign in as the farmer in one Chrome tab and the consumer in another.

| Step | Farmer | Consumer |
| --- | --- | --- |
| Listing | Publish millet at Rs. 100/kg | Open the listing |
| Negotiation | Receive the offer | Offer Rs. 90/kg for 10 kg |
| Counteroffer | Propose Rs. 95/kg | Accept the counteroffer |
| Order | Review the Rs. 950 order and delivery details | Review the agreed total |
| Delivery | Confirm, prepare and start delivery | Track the status |
| Payment demo | View the updated receipt | Complete the simulated payment |
| Completion | Mark delivered | View the final status |

The negotiated price applies to the order. It does not change the public listing price.

## Payments

### Current presentation behavior

After farmer confirmation, the order displays a UPI QR and its total. In presentation mode, the consumer selects **Start demo payment**, then **Simulate successful payment**.

Both portals display **Test payment complete**. The record includes a test reference and time.

**Do not scan the real UPI QR during a demonstration.** The simulation buttons do not transfer money. A real transfer to the personal QR requires checking the receiving bank account before confirming payment.

### Razorpay configuration

Backend Razorpay integration is included. The current QR presentation interface does not provide a completed live card checkout.

Configure these values on the backend only:

```dotenv
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
```

For the local test-key launcher, create `backend/.env.local` with those values, then run:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-backend.ps1
```

The launcher accepts test keys. The environment file is excluded from Git. A new clone requires its own authorized configuration.

The backend webhook route is `POST /api/payments/webhook`. A deployed webhook needs a public HTTPS endpoint and matching signing configuration. Live merchant activation, webhook delivery and payment reconciliation require verification before public use.

## Firebase authentication

For local Firebase configuration, copy the public example file:

```powershell
Copy-Item .env.example .env.local
```

Fill in the public Firebase web app values and restart Vite.

| Variable | Purpose |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Public Firebase web app API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase authentication domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project identifier |
| `VITE_FIREBASE_APP_ID` | Firebase web app identifier |
| `VITE_API_BASE_URL` | Spring Boot API address |

Firebase Hosting can supply public web configuration automatically. Email signup depends on configured Firebase authentication.

Phone authentication requires the Phone provider, allowed SMS region, authorized domain and applicable Firebase SMS settings. **The known OTP connection issue remains unresolved.** Use the demo email accounts for a dependable local presentation.

Keep service-account files and private keys outside frontend code and version control.

## Database access

In MySQL Workbench, create a connection using:

| Setting | Local development value |
| --- | --- |
| Connection name | UzhavarLink DB |
| Hostname | `127.0.0.1` |
| Port | `3308` |
| Username | `uzhavarlink` |
| Password | `uzhavarlink` |
| Default schema | `uzhavarlink` |

These values are the local Docker defaults.

```sql
USE uzhavarlink;
SHOW TABLES;

SELECT code, name_en, name_ta
FROM dry_crops
ORDER BY name_en;

SELECT id, order_no, status, payment_status, fulfilment
FROM orders
ORDER BY id DESC;
```

Migrations live in `backend/src/main/resources/db/migration/`. Let Flyway manage the schema. MySQL data persists in the Compose volume.

## Project structure

```text
UZHAVARLINK/
  src/
    main.tsx              Application entry and routes
    Auth.tsx              Login and signup
    Market.tsx            Market, search and crop guide
    Account.tsx           Farmer portal, cart and account activity
    Crop.tsx              Product details, checkout and order receipt
    DeliveryFields.tsx    Delivery address and phone form
    OrderPayment.tsx      QR display and presentation payments
    api.ts                Spring Boot API requests
    store.ts              Shared models and market state
    ui.tsx                Layout, session and shared components
    catalog.ts            Product labels and categories
    extraProducts.ts      Extended bilingual product catalog
    riceVarieties.ts      Named rice varieties
    cloud.ts              Firebase authentication
    nativePhone.ts        Android phone authentication bridge
    styles.css            Website styling
  public/                 Product assets and static files
  backend/
    src/main/java/com/uzhavarlink/
      controller/         REST endpoints
      dto/                Request models and validation
      entity/             Database entities
      exception/          Central error handling
      repository/         Database access
      service/            Business logic and security
    src/main/resources/
      application.yml     Backend configuration
      db/migration/       Flyway SQL migrations
    pom.xml               Maven configuration
  android-apk/            Android application source
  docker-compose.yml      Local MySQL service
  start-presentation.ps1  Simulated payment launcher
  start-backend.ps1       Razorpay test configuration launcher
  .env.example            Public frontend configuration example
```

## Build and Android

Build the website from the project root:

```powershell
npm.cmd run build
```

Vite writes the website to `dist/`.

Compile the backend:

```powershell
mvn.cmd -f backend/pom.xml clean package -DskipTests
```

The Android source uses the built `dist/` assets. See [Android setup](android-apk/README.md) for build instructions. Firebase Android configuration and signing keys are excluded from Git, and the repository does not include a generated APK.

Website source changes require rebuilding the web assets and APK to update an installed app. Changes to shared backend data appear through the API. A phone must use a reachable LAN or HTTPS backend address because its `localhost` refers to the phone itself.

## Troubleshooting

| Problem | Check or action |
| --- | --- |
| Login says the market service cannot be reached | Start Spring Boot and confirm the health endpoint returns `UP` |
| Database connection fails | Start Docker Desktop, run Compose and confirm MySQL is healthy |
| Port 3308 is occupied | Change the host port and update the backend database URL and Workbench connection |
| Port 8080 is occupied | Stop the previous backend instance or configure another API port |
| Presentation launcher reports missing Maven artifacts | Run Maven online once to download dependencies |
| New product is absent from the market | Check that the farmer published a listing with available stock |
| Another tab shows an older status | Wait for refresh or reload the page |
| OTP fails | Use demo email login and review Firebase configuration |
| Phone app cannot connect | Set `VITE_API_BASE_URL` to a reachable backend address before rebuilding |

To stop MySQL while retaining its data:

```powershell
docker compose stop mysql
```

## Current limitations

- Payments in the presentation are simulated.
- Direct personal UPI QR transfers have no automatic bank confirmation.
- Firebase SMS OTP still needs troubleshooting.
- Report and ban previews remain in browser storage. Central moderation is incomplete.
- Some interface state and older preview records use browser storage. Core connected marketplace transactions use Spring Boot and MySQL.
- Public deployment, production configuration and field testing remain pending.
