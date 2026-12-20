import asyncHandler from '../utils/asyncHandler.js';
import {
  joinWaitlist,
  listMyWaitlist,
  listAllWaitlist,
  cancelWaitlistEntry,
} from '../services/waitlistService.js';

export const postWaitlist = asyncHandler(async (req, res) => {
  const entry = await joinWaitlist(req.body, req.user._id);

  res.status(201).json({
    success: true,
    message: 'Joined waiting list successfully',
    data: { entry },
  });
});

export const getMyWaitlist = asyncHandler(async (req, res) => {
  const result = await listMyWaitlist(req.user._id, req.query);

  res.status(200).json({
    success: true,
    message: 'Your waiting-list entries retrieved successfully',
    data: result,
  });
});

export const getAllWaitlist = asyncHandler(async (req, res) => {
  const result = await listAllWaitlist(req.query);

  res.status(200).json({
    success: true,
    message: 'Waiting-list entries retrieved successfully',
    data: result,
  });
});

export const deleteWaitlistEntry = asyncHandler(async (req, res) => {
  const entry = await cancelWaitlistEntry(req.params.id, req.user._id);

  res.status(200).json({
    success: true,
    message: 'Waiting-list entry cancelled successfully',
    data: { entry },
  });
});
