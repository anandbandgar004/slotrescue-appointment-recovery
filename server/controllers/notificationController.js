import asyncHandler from '../utils/asyncHandler.js';
import {
  listMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../services/notificationService.js';

export const getMyNotifications = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10)));
  const result = await listMyNotifications(req.user._id, { page, limit });

  res.status(200).json({
    success: true,
    message: 'Notifications retrieved successfully',
    data: result,
  });
});

export const patchNotificationRead = asyncHandler(async (req, res) => {
  const notification = await markNotificationRead(req.params.id, req.user._id);

  res.status(200).json({
    success: true,
    message: 'Notification marked as read',
    data: { notification },
  });
});

export const patchAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await markAllNotificationsRead(req.user._id);

  res.status(200).json({
    success: true,
    message: 'All notifications marked as read',
    data: result,
  });
});
