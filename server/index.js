require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const connectDB = require('./db');
const apiRoutes = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Restore original /api/<subpath> when Vercel rewrites /api/(.*) to /api/index.js?__vercel_path=$1
app.use((req, res, next) => {
  if (req.query && req.query.__vercel_path !== undefined) {
    const subPath = String(req.query.__vercel_path || '').replace(/^\/+/, '');
    const urlObj = new URL(req.url, 'http://localhost');
    urlObj.searchParams.delete('__vercel_path');
    const qs = urlObj.searchParams.toString();
    req.url = `/api/${subPath}${qs ? `?${qs}` : ''}`;
  }
  next();
});

// Ensure MongoDB connection is ready for every API request (important for Vercel serverless)
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api', apiRoutes);

// Serve built frontend in local single-command mode
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global error handler
app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File size must be under 20 MB' });
  }
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

if (require.main === module) {
  connectDB()
    .then(() => {
      console.log('Connected to MongoDB');
    })
    .catch((err) => {
      console.error('MongoDB connection failed:', err.message);
    });

  app.listen(PORT, () => {
    console.log(`Doc Manager server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
