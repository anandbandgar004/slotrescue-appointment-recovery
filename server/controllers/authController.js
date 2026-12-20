import asyncHandler from '../utils/asyncHandler.js';
import {
  registerPatient,
  loginUser,
  updateCurrentUser,
} from '../services/authService.js';

export const register = asyncHandler(async (req, res) => {
  const result = await registerPatient(req.body);

  res.status(201).json({
    success: true,
    message: 'Account registered successfully',
    data: result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: result,
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Current user retrieved successfully',
    data: { user: req.user.toJSON() },
  });
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await updateCurrentUser(req.user._id, req.body);

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: { user },
  });
});
