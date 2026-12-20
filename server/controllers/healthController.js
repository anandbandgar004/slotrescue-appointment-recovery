import { getDbStatus } from '../config/db.js';
import env from '../config/env.js';

export const getHealth = (req, res) => {
  const dbStatus = getDbStatus();

  res.status(200).json({
    success: true,
    message: 'SlotRescue API is healthy',
    data: {
      status: 'ok',
      environment: env.NODE_ENV,
      db: dbStatus,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
};
