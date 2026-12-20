import app from './app.js';
import env from './config/env.js';
import { connectDB } from './config/db.js';
import { startLifecycleJob } from './jobs/lifecycleJob.js';

const startServer = async () => {
  try {
    await connectDB();

    let lifecycleTask = null;
    if (env.MONGO_URI) {
      lifecycleTask = startLifecycleJob();
    }

    const server = app.listen(env.PORT, () => {
      console.log(`[Server] SlotRescue API running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    });

    const shutdown = (signal) => {
      console.log(`[Server] ${signal} received. Shutting down gracefully...`);
      if (lifecycleTask) {
        lifecycleTask.stop();
      }
      server.close(() => {
        console.log('[Server] HTTP server closed.');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('unhandledRejection', (err) => {
      console.error('[Server] Unhandled Rejection:', err);
      server.close(() => process.exit(1));
    });
  } catch (error) {
    console.error('[Server] Failed to start:', error.message);
    process.exit(1);
  }
};

startServer();
