const express = require('express');
const compression = require('compression');
const cors = require('cors');
const fs = require('fs');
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


// Serve static frontend client in production.
// In the Docker image the app lives at /app with dist at /app/frontend/dist,
// while in the repo backend/app.js sits next to ../frontend/dist.
const frontendDistPath = [
  path.join(__dirname, 'frontend', 'dist'),
  path.join(__dirname, '..', 'frontend', 'dist')
].find((candidate) => fs.existsSync(path.join(candidate, 'index.html')));
const frontendIndexPath = frontendDistPath && path.join(frontendDistPath, 'index.html');

// Only serve the built SPA when it actually exists. In development the Vite
// dev server handles the frontend, so avoid sending missing files (ENOENT).
if (frontendDistPath) {
  app.use(express.static(frontendDistPath, {
    setHeaders(res, filePath) {
      // SW script and HTML shell must always be revalidated so deploys take
      // effect immediately; hashed assets are immutable per-file.
      if (filePath.endsWith('sw.js') || filePath.endsWith('index.html') || filePath.endsWith('registerSW.js')) {
        res.setHeader('Cache-Control', 'no-cache');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    }
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/assets')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(frontendIndexPath);
  });
}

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
