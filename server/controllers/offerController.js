import asyncHandler from '../utils/asyncHandler.js';
import {
  acceptOffer,
  declineOffer,
  listMyOffers,
  listAllOffers,
} from '../services/recoveryService.js';

export const getMyOffers = asyncHandler(async (req, res) => {
  const result = await listMyOffers(req.user._id, req.query);

  res.status(200).json({
    success: true,
    message: 'Your recovery offers retrieved successfully',
    data: result,
  });
});

export const postAcceptOffer = asyncHandler(async (req, res) => {
  const appointment = await acceptOffer(req.params.id, req.user._id);

  res.status(200).json({
    success: true,
    message: 'Recovery offer accepted and appointment confirmed',
    data: { appointment },
  });
});

export const postDeclineOffer = asyncHandler(async (req, res) => {
  const offer = await declineOffer(req.params.id, req.user._id);

  res.status(200).json({
    success: true,
    message: 'Recovery offer declined',
    data: { offer },
  });
});

export const getAllOffers = asyncHandler(async (req, res) => {
  const result = await listAllOffers(req.query);

  res.status(200).json({
    success: true,
    message: 'Recovery offers retrieved successfully',
    data: result,
  });
});
