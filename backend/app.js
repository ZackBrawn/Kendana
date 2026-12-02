const express = require('express');
const compression = require('compression');
const cors = require('cors');
const path = require('path');
const { prisma } = require('./config/db');
const routes = require('./routes');
const { startCustomNotificationScheduler } = require('./services/customNotificationScheduler');
const { bootstrapAdmin } = require('./services/bootstrapAdmin');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(compression());
app.use(express.json());

// Register API Routes
app.use('/api', routes);

// Serve static frontend client in production
const frontendDistPath = path.join(__dirname, '../frontend/dist');
app.use(express.static(frontendDistPath));
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api') && !req.path.startsWith('/assets')) {
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  } else {
    res.status(404).json({ error: 'Asset not found' });
  }
});

async function startServer() {
  try {
    await bootstrapAdmin();
    app.listen(PORT, () => {
      console.log(`Kendana Backend API running on http://localhost:${PORT}`);
      startCustomNotificationScheduler();
    });
  } catch (error) {
    console.error('Failed to initialize Kendana:', error);
    await prisma.$disconnect();
    process.exitCode = 1;
  }
}

startServer();
