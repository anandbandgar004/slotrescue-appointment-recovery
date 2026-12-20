import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env first, then fallback to root .env without overwriting
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),
  MONGO_URI: process.env.MONGO_URI || '',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  JWT_SECRET: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev_only_slotrescue_jwt_secret'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  CLINIC_TIMEZONE: process.env.CLINIC_TIMEZONE || 'UTC',
  RECOVERY_OFFER_TTL_MINUTES: parseInt(process.env.RECOVERY_OFFER_TTL_MINUTES || '15', 10),
  MIN_RECOVERY_LEAD_MINUTES: parseInt(process.env.MIN_RECOVERY_LEAD_MINUTES || '15', 10),
};

if (!env.MONGO_URI && env.NODE_ENV === 'production') {
  throw new Error('MONGO_URI environment variable is required in production.');
}

if (!env.JWT_SECRET && env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET environment variable is required in production.');
}

export default env;
