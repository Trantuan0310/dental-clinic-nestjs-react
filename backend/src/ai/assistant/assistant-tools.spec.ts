import { RefBook, toolsFor, type ToolContext } from './assistant-tools';

const actor = {
  sub: 'desk',
  email: 'desk@test.invalid',
  permissions: ['patient.read', 'invoice.read.any'],
};
const run = (name: string, args: Record<string, unknown>, services: unknown) =>
  toolsFor(actor)
    .find(t => t.name === name)!
    .run(args, { actor, refs: new RefBook(), actions: [], services } as unknown as ToolContext);

describe('assistant read tools: dates are clinic dates (Asia/Ho_Chi_Minh)', () => {
  // 01:30 on 2 September in Vietnam is still 1 September in UTC.
  const afterMidnight = new Date('2026-09-01T18:30:00Z');

  it('gives the last visit on the clinic day, not the UTC day', async () => {
    const lookup = jest.fn().mockResolvedValue({
      candidates: [
        { id: 'p1', fullName: 'A', gender: 'FEMALE', dob: null, lastVisitAt: afterMidnight },
      ],
    });
    const result = (await run('find_patient', { name: 'A' }, { patients: { lookup } })) as {
      patients: Array<{ lastVisit: string }>;
    };
    expect(result.patients[0].lastVisit).toBe('2026-09-02');
  });

  it('gives the issue date of an unpaid invoice on the clinic day', async () => {
    const listInvoices = jest.fn().mockResolvedValue({
      summary: { invoiceCount: 1, totalOutstanding: '100000' },
      data: [
        {
          patientId: 'p1',
          patientName: 'A',
          code: 'INV-1',
          outstandingAmount: '100000',
          issuedAt: afterMidnight.toISOString(),
        },
      ],
    });
    const result = (await run('unpaid_invoices', {}, { billing: { listInvoices } })) as {
      invoices: Array<{ issuedAt: string }>;
    };
    expect(result.invoices[0].issuedAt).toBe('2026-09-02');
  });
});
