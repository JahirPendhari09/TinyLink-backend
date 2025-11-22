// backend/server.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tinylink')
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// Link Schema
const linkSchema = new mongoose.Schema({
  shortCode: { 
    type: String, 
    required: true, 
    unique: true,
    match: /^[A-Za-z0-9]{6,8}$/
  },
  targetUrl: { 
    type: String, 
    required: true 
  },
  clicks: { 
    type: Number, 
    default: 0 
  },
  lastClicked: { 
    type: Date, 
    default: null 
  },
  createdAt: { 
    type: Date, 
    default: Date.now 
  }
});

const Link = mongoose.model('Link', linkSchema);

// Health Check
app.get('/healthz', (req, res) => {
  res.status(200).json({ 
    ok: true, 
    version: '1.0',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// API Routes

// Create Link
app.post('/api/links', async (req, res) => {
  try {
    const { shortCode, targetUrl } = req.body;

    // Validate URL
    try {
      new URL(targetUrl);
    } catch {
      return res.status(400).json({ error: 'Invalid URL format' });
    }

    // Validate short code format
    if (!/^[A-Za-z0-9]{6,8}$/.test(shortCode)) {
      return res.status(400).json({ 
        error: 'Short code must be 6-8 alphanumeric characters' 
      });
    }

    // Check if code exists
    const existing = await Link.findOne({ shortCode });
    if (existing) {
      return res.status(409).json({ error: 'Short code already exists' });
    }

    const link = new Link({ shortCode, targetUrl });
    await link.save();

    res.status(201).json(link);
  } catch (error) {
    console.error('Create link error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get All Links
app.get('/api/links', async (req, res) => {
  try {
    const links = await Link.find().sort({ createdAt: -1 });
    res.json(links);
  } catch (error) {
    console.error('Get links error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get Single Link Stats
app.get('/api/links/:code', async (req, res) => {
  try {
    const link = await Link.findOne({ shortCode: req.params.code });
    if (!link) {
      return res.status(404).json({ error: 'Link not found' });
    }
    res.json(link);
  } catch (error) {
    console.error('Get link error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete Link
app.delete('/api/links/:code', async (req, res) => {
  try {
    const link = await Link.findOneAndDelete({ shortCode: req.params.code });
    if (!link) {
      return res.status(404).json({ error: 'Link not found' });
    }
    res.json({ message: 'Link deleted successfully' });
  } catch (error) {
    console.error('Delete link error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Redirect Route (must be last to avoid conflicts)
app.get('/:code', async (req, res) => {
  try {
    const link = await Link.findOne({ shortCode: req.params.code });
    
    if (!link) {
      return res.status(404).json({ error: 'Link not found' });
    }

    // Increment clicks and update last clicked
    link.clicks += 1;
    link.lastClicked = new Date();
    await link.save();

    // Perform 302 redirect
    res.redirect(302, link.targetUrl);
  } catch (error) {
    console.error('Redirect error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});