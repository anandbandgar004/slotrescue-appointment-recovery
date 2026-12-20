import mongoose from 'mongoose';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const waitlistEntrySchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient ID is required'],
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: [true, 'Service ID is required'],
    },
    preferredDates: {
      type: [String],
      required: [true, 'At least one preferred date is required'],
      validate: [
        {
          validator: (arr) => Array.isArray(arr) && arr.length > 0,
          message: 'At least one preferred date must be provided',
        },
        {
          validator: (arr) => arr.every((d) => DATE_REGEX.test(d)),
          message: 'All preferred dates must be in YYYY-MM-DD format',
        },
      ],
    },
    preferredTimeStart: {
      type: String,
      required: [true, 'Preferred start time is required'],
      match: [HHMM_REGEX, 'preferredTimeStart must be in 24h HH:mm format'],
    },
    preferredTimeEnd: {
      type: String,
      required: [true, 'Preferred end time is required'],
      match: [HHMM_REGEX, 'preferredTimeEnd must be in 24h HH:mm format'],
      validate: {
        validator: function (val) {
          return !this.preferredTimeStart || val > this.preferredTimeStart;
        },
        message: 'preferredTimeEnd must be after preferredTimeStart',
      },
    },
    priorityScore: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'OFFERED', 'FULFILLED', 'CANCELLED', 'EXPIRED'],
      default: 'ACTIVE',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, 'Notes cannot exceed 300 characters'],
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

waitlistEntrySchema.index({ serviceId: 1, status: 1, priorityScore: -1, createdAt: 1 });
waitlistEntrySchema.index({ patientId: 1, status: 1 });

const WaitlistEntry = mongoose.model('WaitlistEntry', waitlistEntrySchema);
export default WaitlistEntry;
