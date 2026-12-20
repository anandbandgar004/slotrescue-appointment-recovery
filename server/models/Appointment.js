import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema(
  {
    slotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AppointmentSlot',
      required: [true, 'Slot ID is required'],
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: [true, 'Service ID is required'],
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient ID is required'],
    },
    status: {
      type: String,
      enum: ['CONFIRMED', 'CANCELLED', 'COMPLETED'],
      default: 'CONFIRMED',
    },
    wasRecovered: {
      type: Boolean,
      default: false,
    },
    recoveryAttempted: {
      type: Boolean,
      default: false,
    },
    recoveryOfferId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecoveryOffer',
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Cancellation reason cannot exceed 300 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Prevent double-booking: at most one CONFIRMED appointment per slot
appointmentSchema.index(
  { slotId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'CONFIRMED' },
  }
);
appointmentSchema.index({ patientId: 1, status: 1, createdAt: -1 });
appointmentSchema.index({ status: 1, cancelledAt: -1 });

const Appointment = mongoose.model('Appointment', appointmentSchema);
export default Appointment;
