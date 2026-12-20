import { Service, ActivityLog } from '../models/index.js';
import AppError from '../utils/AppError.js';

export const listServices = async ({ includeInactive = false, isAdmin = false }) => {
  const filter = includeInactive && isAdmin ? {} : { isActive: true };
  return Service.find(filter).sort({ category: 1, name: 1 }).lean();
};

export const createService = async (payload, adminId) => {
  const existing = await Service.findOne({ name: payload.name });
  if (existing) {
    throw new AppError('A service with this name already exists.', 409);
  }

  const service = await Service.create(payload);

  await ActivityLog.create({
    actorId: adminId,
    action: 'SERVICE_CREATED',
    entityType: 'Service',
    entityId: service._id,
    details: { name: service.name, durationMinutes: service.durationMinutes },
  });

  return service;
};

export const updateService = async (serviceId, updates, adminId) => {
  const service = await Service.findByIdAndUpdate(serviceId, updates, {
    new: true,
    runValidators: true,
  });

  if (!service) {
    throw new AppError('Service not found.', 404);
  }

  await ActivityLog.create({
    actorId: adminId,
    action: updates.isActive === false ? 'SERVICE_DEACTIVATED' : 'SERVICE_UPDATED',
    entityType: 'Service',
    entityId: service._id,
    details: updates,
  });

  return service;
};
