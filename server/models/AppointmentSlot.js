import mongoose from 'mongoose';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const appointmentSlotSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: [true, 'Service ID is required'],
    },
    date: {
      type: String,
      required: [true, 'Date is required'],
      match: [DATE_REGEX, 'Date must be in YYYY-MM-DD format'],
    },
    startTime: {
      type: Date,
      required: [true, 'Start time is required'],
    },
    endTime: {
      type: Date,
      required: [true, 'End time is required'],
      validate: {
        validator: function (val) {
          return !this.startTime || val > this.startTime;
        },
        message: 'End time must be after start time',
      },
    },
    startTimeHHmm: {
      type: String,
      required: [true, 'Start time (HH:mm) is required'],
      match: [HHMM_REGEX, 'startTimeHHmm must be in 24h HH:mm format'],
    },
    endTimeHHmm: {
      type: String,
      required: [true, 'End time (HH:mm) is required'],
      match: [HHMM_REGEX, 'endTimeHHmm must be in 24h HH:mm format'],
    },
    status: {
      type: String,
      enum: ['AVAILABLE', 'BOOKED', 'RECOVERING', 'EXPIRED'],
      default: 'AVAILABLE',
    },
    isRecovered: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator user ID is required'],
    },
  },
  {
    timestamps: true,
  }
);

appointmentSlotSchema.index({ serviceId: 1, startTime: 1 }, { unique: true });
appointmentSlotSchema.index({ serviceId: 1, status: 1, date: 1, startTime: 1 });

const AppointmentSlot = mongoose.model('AppointmentSlot', appointmentSlotSchema);
export default AppointmentSlot;
