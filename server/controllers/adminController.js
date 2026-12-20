import asyncHandler from '../utils/asyncHandler.js';
import {
  getRecoveryAnalytics,
  listActivityLogs,
} from '../services/analyticsService.js';

export const getAnalytics = asyncHandler(async (_req, res) => {
  const analytics = await getRecoveryAnalytics();

  res.status(200).json({
    success: true,
    message: 'Recovery analytics retrieved successfully',
    data: analytics,
  });
});

export const getActivityLogs = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '25', 10)));
  const result = await listActivityLogs({
    action: req.query.action,
    entityType: req.query.entityType,
    page,
    limit,
  });

  res.status(200).json({
    success: true,
    message: 'Activity logs retrieved successfully',
    data: result,
  });
});
