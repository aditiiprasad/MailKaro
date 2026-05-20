# MailKaro 

A lightning-fast, full-stack bulk email sender utility.

![alt text](demo.png)

MailKaro allows you to send completely individualized, personalized emails with attachments automatically, while bypassing the need for BCCs or complex SaaS setups.

## ✨ Features

- **True Individual Emails:** Sends emails one-by-one sequentially, not via BCC.
- **Smart Personalization:** Automatically prepends `Hi [Name],` or `Hi,` before your custom body.
- **PDF Attachments:** Upload your pdf once, and it attaches to every outgoing email.
- **Flexible Recipient Input:** Paste directly into the UI using an `email|Name` format, or upload a CSV.
- **Anti-Spam Throttling:** Configurable delay (in seconds) between each email to prevent triggering Gmail's spam filters.
- **Execution Controls:** Play, Pause, and Stop your ongoing campaigns on the fly.
- **Real-Time Telemetry:** Live terminal-style logs, progress bar, and status tracking (Sent/Failed/Pending).
- **Fault Tolerant:** Continues sending even if one email fails, with a 1-click export for failed addresses.
- **No Database Required:** Lightweight in-memory queue system.

## 🛠️ Tech Stack

**Frontend:**
- React (Vite)
- Tailwind CSS (Custom Dark Mode UI)
- Axios for polling/API requests

**Backend:**
- Node.js & Express
- Nodemailer (SMTP engine)
- Multer (File handling)

---

## 🏗️ System Architecture & Design

MailKaro uses a **Decoupled Asynchronous Worker** architecture. To keep the application lightweight and strictly a local utility, it intentionally omits a traditional database and message broker (like Redis/RabbitMQ), relying instead on Node.js's event loop and an in-memory state machine.

### Architecture Diagram

```text
[ React Frontend ]  <--- (1 sec Polling) --->  [ Express REST API ]
       |                                                |
  (Start Job)                                     (State Mutation)
       v                                                v
[ API Endpoints ] --- (Detached Call) ----> [ Background Worker Loop ]
                                                        |
                                                 (SMTP Protocol)
                                                        v
[ Local File System ] <--- (Read PDF) ------ [ Nodemailer Engine ]
   (Uploads Dir)                                        |
                                                        v
                                              [ Gmail SMTP Server ]

```

### Component Breakdown

#### 1. Presentation Layer (React + Vite)

* **State Management:** Uses standard React hooks (`useState`, `useEffect`).
* **Real-time Telemetry (Polling):** Instead of heavier WebSockets, the frontend implements a lightweight `setInterval` polling mechanism. While a job is `running` or `paused`, it fetches the state from the backend every 1,000ms to update the progress bar, logs, and UI instantly.

#### 2. API Layer (Node.js + Express)

* **Non-Blocking Endpoints:** The `/api/jobs/start` endpoint parses the form data, saves the PDF to the disk via `multer`, initializes the job in the in-memory store, and *immediately* returns a `200 OK` with the `jobId`.
* **In-Memory Store:** Job state (recipients array, current index, logs, credentials) is stored in a JavaScript object (`const jobs = {}`). This acts as our lightweight database.

#### 3. Background Worker (Async Execution)

* **Detached Loop:** The `processJob(jobId)` function is called without an `await`. This detaches the function from the HTTP request lifecycle, allowing it to run infinitely in the background as long as the Node server is alive.
* **State Machine:** The worker constantly checks `job.status`. If the API mutates the state to `paused`, the loop `awaits` a 1-second timeout and checks again, effectively freezing the loop without killing it.
* **Throttling Engine:** Injects an artificial `Promise` delay between SMTP calls to respect Gmail's rate limits and avoid spam classification.

### Design Decisions & Trade-offs

| Decision | Why it was chosen | Trade-off |
| --- | --- | --- |
| **No Database (MongoDB/SQL)** | Maximum portability. The user can clone and run it instantly without setting up local database daemons. | Data is ephemeral. If the Node server crashes or restarts, ongoing jobs and logs are lost. |
| **HTTP Polling vs. WebSockets** | Simplicity. For a single-tenant local utility, firing an HTTP GET request once a second uses negligible resources while vastly simplifying backend logic. | Not scalable for a multi-user cloud SaaS (would cause high server load). |
| **Sequential vs. Parallel Sending** | Nodemailer is forced to wait for one email to finish before starting the next. This prevents Gmail from immediately rate-limiting the IP address for parallel connection flooding. | Slower overall execution time (e.g., 100 emails at 5s delay = ~8.5 minutes). |

---

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) installed on your machine.
- A **Gmail App Password** (Standard Google passwords will not work. See instructions below).

### 1. Setup the Backend
Open a terminal and navigate to the backend directory:
```bash
cd backend
npm install
npm start
```
*The backend will run on `http://localhost:3000*`

### 2. Setup the Frontend

Open a second terminal window and navigate to the frontend directory:

```bash
cd frontend
npm install
npm run dev

```

*The frontend will run on `http://localhost:5173*`

---

## 📖 Usage Guide

1. **Authenticate:** Enter your Gmail address and 16-character App Password.
2. **Draft Content:** Enter a subject line and your email body. *(Note: Do not write "Hi Name", the app does this automatically!)*
3. **Attach:** Upload your `.pdf` file.
4. **Add Recipients:** Paste your targets into the text area using the format `email|Name` (one per line).
*Example:*
```text
recruiter@company.com|Sarah
techlead@startup.io|John
general@business.com
```
5. **Set Delay:** Keep the delay at **5+ seconds** to avoid rate-limiting.
6. **Execute:** Click **Start Sending** and monitor the live terminal logs!

---

## ⚠️ Disclaimer & Best Practices
- **Rate Limits:** Gmail limits standard accounts to roughly 500 emails per day. Use responsibly.







