import mongoose from 'mongoose';
import env from './env.js';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export const connectDB = async () => {
  if (!env.MONGO_URI) {
    console.warn('[DB] MONGO_URI is not set. Skipping MongoDB connection in development.');
    return null;
  }

  const conn = await mongoose.connect(env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
  });

  console.log(`[DB] MongoDB connected: ${conn.connection.host}`);
  return conn;
};

export const getDbStatus = () => {
  return READY_STATES[mongoose.connection.readyState] || 'unknown';
};
