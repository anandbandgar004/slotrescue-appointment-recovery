import cron from 'node-cron';
import { runLifecycleSweep } from '../services/recoveryService.js';

let isRunning = false;

export const startLifecycleJob = () => {
  // Run every 30 seconds
  const task = cron.schedule('*/30 * * * * *', async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await runLifecycleSweep();
    } catch (error) {
      console.error('[LifecycleJob] Sweep error:', error.message);
    } finally {
      isRunning = false;
    }
  });

  console.log('[LifecycleJob] Scheduled recovery & lifecycle sweep (every 30s).');
  return task;
};
