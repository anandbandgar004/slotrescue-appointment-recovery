/**
 * Full-fit matching semantics:
 * Slot date must be in entry.preferredDates and [slotStart, slotEnd] must fit
 * completely inside [preferredTimeStart, preferredTimeEnd].
 */
export const isSlotMatchingWaitlist = (slot, entry) => {
  if (!slot || !entry) return false;
  if (slot.serviceId.toString() !== entry.serviceId.toString()) return false;
  if (!entry.preferredDates.includes(slot.date)) return false;

  return (
    slot.startTimeHHmm >= entry.preferredTimeStart &&
    slot.endTimeHHmm <= entry.preferredTimeEnd
  );
};
