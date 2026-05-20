const express = require('express');
const cors = require('cors');
const multer = require('multer');
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');

const app = express();

// --- MIDDLEWARE ---
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// --- FILE UPLOAD SETUP ---
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

// --- IN-MEMORY DATABASE ---
const jobs = {};

// Helper: Basic email validation
const isValidEmail = (email) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

// --- ENDPOINTS ---

// 1. Start a new bulk email job
app.post('/api/jobs/start', upload.fields([{ name: 'resume', maxCount: 1 }, { name: 'csv', maxCount: 1 }]), (req, res) => {
    try {
        const { email, password, subject, body, delay, manualRecipients } = req.body;
        const resumeFile = req.files['resume'] ? req.files['resume'][0] : null;
        const csvFile = req.files['csv'] ? req.files['csv'][0] : null;

        if (!email || !password || !subject || !body) {
            return res.status(400).json({ error: 'Missing required credentials or email content.' });
        }

        const recipients = [];
        const seen = new Set();

        const addRecipient = (emailAddr, name) => {
            const cleanEmail = emailAddr.trim();
            if (isValidEmail(cleanEmail) && !seen.has(cleanEmail)) {
                recipients.push({ email: cleanEmail, name: name ? name.trim() : '', status: 'pending', error: null });
                seen.add(cleanEmail);
            }
        };

        // Parse Textarea (Format: email|Name)
        if (manualRecipients) {
            const lines = manualRecipients.split('\n');
            lines.forEach(line => {
                const parts = line.split('|');
                if (parts[0]) addRecipient(parts[0], parts[1]);
            });
        }

        // Parse optional CSV (Format: email,name)
        if (csvFile) {
            const csvData = fs.readFileSync(csvFile.path, 'utf8');
            const lines = csvData.split('\n');
            lines.forEach((line, index) => {
                if (index === 0 && line.toLowerCase().includes('email')) return; // skip header
                const parts = line.split(',');
                if (parts[0]) addRecipient(parts[0], parts[1]);
            });
        }

        if (recipients.length === 0) {
            return res.status(400).json({ error: 'No valid recipients found. Please check your format.' });
        }

        const jobId = Date.now().toString();
        
        jobs[jobId] = {
            id: jobId,
            status: 'running',
            recipients,
            currentIndex: 0,
            sent: 0,
            failed: 0,
            delay: parseInt(delay) || 5,
            logs: [`[${new Date().toLocaleTimeString()}] Job initialized with ${recipients.length} recipients.`],
            credentials: { email, password },
            content: { subject, body, resumePath: resumeFile ? resumeFile.path : null, resumeName: resumeFile ? resumeFile.originalname : null }
        };

        // Start background worker (detached)
        processJob(jobId);

        res.json({ jobId, total: recipients.length });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 2. Status Polling (Frontend calls this every second)
app.get('/api/jobs/:id/status', (req, res) => {
    const job = jobs[req.params.id];
    if (!job) return res.status(404).json({ error: 'Job not found' });
    
    res.json({
        status: job.status,
        total: job.recipients.length,
        sent: job.sent,
        failed: job.failed,
        pending: job.recipients.length - job.currentIndex,
        currentIndex: job.currentIndex,
        logs: job.logs,
        recipients: job.recipients
    });
});

// 3. Control Endpoints (Pause, Resume, Stop)
app.post('/api/jobs/:id/pause', (req, res) => {
    if (jobs[req.params.id]) jobs[req.params.id].status = 'paused';
    res.sendStatus(200);
});

app.post('/api/jobs/:id/resume', (req, res) => {
    if (jobs[req.params.id]) jobs[req.params.id].status = 'running';
    res.sendStatus(200);
});

app.post('/api/jobs/:id/stop', (req, res) => {
    if (jobs[req.params.id]) jobs[req.params.id].status = 'stopped';
    res.sendStatus(200);
});


// --- BACKGROUND WORKER ---
async function processJob(jobId) {
    const job = jobs[jobId];
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: job.credentials.email, pass: job.credentials.password }
    });

    while (job.currentIndex < job.recipients.length && job.status !== 'stopped') {
        if (job.status === 'paused') {
            await new Promise(r => setTimeout(r, 1000));
            continue;
        }

        const recipient = job.recipients[job.currentIndex];
        
        // Personalization Logic
        const greeting = recipient.name ? `Hi ${recipient.name},` : `Hi,`;
        const customBody = `${greeting}\n\n${job.content.body}`;

        const mailOptions = {
            from: job.credentials.email,
            to: recipient.email,
            subject: job.content.subject,
            text: customBody,
            attachments: job.content.resumePath ? [{
                filename: job.content.resumeName,
                path: job.content.resumePath
            }] : []
        };

        try {
            await transporter.sendMail(mailOptions);
            job.sent++;
            recipient.status = 'sent';
            job.logs.push(`[${new Date().toLocaleTimeString()}] SUCCESS -> ${recipient.email}`);
        } catch (error) {
            job.failed++;
            recipient.status = 'failed';
            recipient.error = error.message;
            job.logs.push(`[${new Date().toLocaleTimeString()}] FAILED -> ${recipient.email}: ${error.message}`);
        }

        job.currentIndex++;

        // Delay logic (avoid Gmail spam detection)
        if (job.currentIndex < job.recipients.length && job.status === 'running') {
            job.logs.push(`[${new Date().toLocaleTimeString()}] Waiting ${job.delay} seconds...`);
            await new Promise(r => setTimeout(r, job.delay * 1000));
        }
    }

    if (job.status !== 'stopped') {
        job.status = 'completed';
        job.logs.push(`[${new Date().toLocaleTimeString()}] Job Completed.`);
    }
}

const PORT = 3000;
app.listen(PORT, () => console.log(`🚀 MailKaro Backend running on http://localhost:${PORT}`));