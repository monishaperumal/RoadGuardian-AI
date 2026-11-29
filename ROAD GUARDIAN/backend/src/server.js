require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');
const { initDatabase } = require('./database/schema');
const { seedDatabase } = require('./database/seed');

// Route imports
const authRoutes = require('./routes/auth');
const incidentRoutes = require('./routes/incidents');
const aiRoutes = require('./routes/ai');
const visionRoutes = require('./routes/vision');
const userRoutes = require('./routes/users');
const adminRoutes = require('./routes/admin');
const authorityRoutes = require('./routes/authorities');
const complaintRoutes = require('./routes/complaints');
const routeRoutes = require('./routes/routes');
const { getEmailConfigStatus } = require('./services/emailService');

const app = express();
const PORT = process.env.PORT || 5000;

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 10000 : 500,
  message: { error: 'Too many requests, please try again later.' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 5000 : 100,
  message: { error: 'Too many authentication attempts, please try again later.' }
});

// Middleware
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, true);
  },
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files for uploads
app.use('/uploads', express.static(path.join(__dirname, '../../data/uploads')));

// Apply rate limiting
app.use('/api/', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/vision', visionRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/authorities', authorityRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/routes', routeRoutes);

// Health check
app.get('/api/health', (req, res) => {
  const emailConfig = getEmailConfigStatus();
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    services: {
      database: 'connected',
      ai: process.env.GEMINI_API_KEY ? 'configured' : 'demo_mode',
      email: emailConfig.configured ? 'configured' : 'draft_mode',
    }
  });
});

// 404 handler for API routes
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  next();
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File size exceeds the 10MB limit' });
  }
  res.status(500).json({ error: 'An internal server error occurred' });
});

// Initialize and start
async function start() {
  try {
    initDatabase();
    await seedDatabase();
    
    app.listen(PORT, () => {
      console.log(`\n🛡️  Road Guardian AI Backend`);
      console.log(`📡 Server running at: http://localhost:${PORT}`);
      console.log(`🏥 Health check: http://localhost:${PORT}/api/health`);
      console.log(`🤖 AI Mode: ${process.env.GEMINI_API_KEY ? 'AI-Powered (Gemini)' : 'Demo Rule-Based'}`);
      console.log(`\n`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
