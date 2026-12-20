import asyncHandler from '../utils/asyncHandler.js';
import {
  listServices,
  createService,
  updateService,
} from '../services/serviceService.js';

export const getServices = asyncHandler(async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const isAdmin = req.user?.role === 'ADMIN';
  const services = await listServices({ includeInactive, isAdmin });

  res.status(200).json({
    success: true,
    message: 'Services retrieved successfully',
    data: { services },
  });
});

export const postService = asyncHandler(async (req, res) => {
  const service = await createService(req.body, req.user._id);

  res.status(201).json({
    success: true,
    message: 'Service created successfully',
    data: { service },
  });
});

export const patchService = asyncHandler(async (req, res) => {
  const service = await updateService(req.params.id, req.body, req.user._id);

  res.status(200).json({
    success: true,
    message: 'Service updated successfully',
    data: { service },
  });
});
