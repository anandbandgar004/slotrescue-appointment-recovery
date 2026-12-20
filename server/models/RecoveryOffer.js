import mongoose from 'mongoose';

const recoveryOfferSchema = new mongoose.Schema(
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
    waitlistEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WaitlistEntry',
      required: [true, 'Waitlist entry ID is required'],
    },
    cancelledAppointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: [true, 'Cancelled appointment ID is required'],
    },
    status: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED'],
      default: 'PENDING',
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiration timestamp is required'],
    },
    respondedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent more than one PENDING offer per slot
recoveryOfferSchema.index(
  { slotId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'PENDING' },
  }
);
recoveryOfferSchema.index({ status: 1, expiresAt: 1 });
recoveryOfferSchema.index({ patientId: 1, status: 1, createdAt: -1 });
recoveryOfferSchema.index({ slotId: 1, patientId: 1, status: 1 });

const RecoveryOffer = mongoose.model('RecoveryOffer', recoveryOfferSchema);
export default RecoveryOffer;
