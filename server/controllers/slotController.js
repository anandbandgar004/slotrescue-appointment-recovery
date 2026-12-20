import asyncHandler from '../utils/asyncHandler.js';
import {
  listSlots,
  generateSlots,
  updateSlotStatus,
  deleteSlot,
} from '../services/slotService.js';

export const getSlots = asyncHandler(async (req, res) => {
  const result = await listSlots({
    ...req.query,
    userRole: req.user.role,
  });

  res.status(200).json({
    success: true,
    message: 'Appointment slots retrieved successfully',
    data: result,
  });
});

export const postGenerateSlots = asyncHandler(async (req, res) => {
  const result = await generateSlots(req.body, req.user._id);

  res.status(201).json({
    success: true,
    message: `Generated ${result.createdCount} slot(s) (${result.skippedCount} skipped)`,
    data: result,
  });
});

export const patchSlot = asyncHandler(async (req, res) => {
  const slot = await updateSlotStatus(req.params.id, req.body.status, req.user._id);

  res.status(200).json({
    success: true,
    message: 'Slot updated successfully',
    data: { slot },
  });
});

export const removeSlot = asyncHandler(async (req, res) => {
  await deleteSlot(req.params.id, req.user._id);

  res.status(200).json({
    success: true,
    message: 'Slot deleted successfully',
    data: null,
  });
});
