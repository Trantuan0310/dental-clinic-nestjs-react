import { Prisma } from '@prisma/client';

/**
 * Start a new encounter's clinical note with the reason the patient gave when
 * booking, so the chief complaint (needed to close, BR-MR-013) is already
 * there. Used by both "start encounter" paths (the doctor's queue and the
 * front desk), only when the encounter row is created.
 */
export async function startNoteFromBooking(
  tx: Prisma.TransactionClient,
  encounterId: string,
  appointment: { chiefComplaint: string | null; reason: string | null },
  actorId: string,
): Promise<void> {
  const reason = (appointment.chiefComplaint ?? appointment.reason ?? '').trim();
  if (!reason) return;
  await tx.clinicalNote.create({
    data: { encounterId, chiefComplaint: reason.slice(0, 2000), lastEditedBy: actorId },
  });
}
