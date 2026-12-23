import { Prisma } from '@prisma/client';
import { startNoteFromBooking } from './booking-note';

describe('startNoteFromBooking', () => {
  const create = jest.fn();
  const tx = { clinicalNote: { create } } as unknown as Prisma.TransactionClient;

  beforeEach(() => create.mockReset());

  it('starts the note with the chief complaint given at booking', async () => {
    await startNoteFromBooking(
      tx,
      'enc-1',
      { chiefComplaint: '  Đau răng 37  ', reason: 'Khám' },
      'doc-1',
    );
    expect(create).toHaveBeenCalledWith({
      data: { encounterId: 'enc-1', chiefComplaint: 'Đau răng 37', lastEditedBy: 'doc-1' },
    });
  });

  it('falls back to the booking reason and keeps at most 2000 characters', async () => {
    await startNoteFromBooking(
      tx,
      'enc-1',
      { chiefComplaint: null, reason: 'x'.repeat(2500) },
      'doc-1',
    );
    expect(create.mock.calls[0][0].data.chiefComplaint).toHaveLength(2000);
  });

  it('writes nothing when the patient gave no reason', async () => {
    await startNoteFromBooking(tx, 'enc-1', { chiefComplaint: '   ', reason: null }, 'doc-1');
    await startNoteFromBooking(tx, 'enc-1', { chiefComplaint: null, reason: null }, 'doc-1');
    expect(create).not.toHaveBeenCalled();
  });
});
