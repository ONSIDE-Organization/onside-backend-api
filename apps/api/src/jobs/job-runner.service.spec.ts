import { JobRunnerService } from './job-runner.service';
import { createPrismaMock, exceptionCode } from '../testing/prisma-mock';

describe('JobRunnerService', () => {
  const prisma = createPrismaMock();
  const sync = { execute: jest.fn() };
  const lock = { execute: jest.fn() };
  const score = { executeBatch: jest.fn() };
  const service = new JobRunnerService(prisma as any, sync as any, lock as any, score as any);

  beforeEach(() => jest.clearAllMocks());

  it('rejects a job that is already running', async () => {
    prisma.jobRun.findFirst.mockResolvedValue({ id: 'run-1' });
    try {
      await service.run('CATALOG_SYNC', 'ADMIN', 'admin-1');
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('JOB_ALREADY_RUNNING');
    }
  });

  it('records a successful lock run', async () => {
    prisma.jobRun.findFirst.mockResolvedValue(null);
    prisma.jobRun.create.mockResolvedValue({ id: 'run-2', job: 'LOCK_PREDICTIONS' });
    prisma.jobRun.update.mockResolvedValue({ id: 'run-2', status: 'SUCCESS' });
    lock.execute.mockResolvedValue(3);

    await expect(service.run('LOCK_PREDICTIONS', 'ADMIN', 'admin-1')).resolves.toEqual({
      id: 'run-2',
      status: 'SUCCESS',
    });
    expect(lock.execute).toHaveBeenCalled();
  });
});
