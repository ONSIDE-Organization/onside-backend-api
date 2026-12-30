import { JobRunnerService } from './job-runner.service';
import { createPrismaMock, exceptionCode } from '../testing/prisma-mock';

describe('JobRunnerService', () => {
  const prisma = createPrismaMock();
  const sync = { execute: jest.fn(), executeDaily: jest.fn(), executeFixtures: jest.fn() };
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

  it('runs the daily catalog job for cron and a full import for admins', async () => {
    prisma.jobRun.findFirst.mockResolvedValue(null);
    prisma.jobRun.create.mockResolvedValue({ id: 'run-4', job: 'CATALOG_SYNC' });
    prisma.jobRun.update.mockResolvedValue({ id: 'run-4', status: 'SUCCESS' });
    sync.executeDaily.mockResolvedValue({ mode: 'daily' });
    sync.execute.mockResolvedValue({ competitions: 2 });

    await service.run('CATALOG_SYNC', 'CRON');
    expect(sync.executeDaily).toHaveBeenCalled();
    expect(sync.execute).not.toHaveBeenCalled();

    await service.run('CATALOG_SYNC', 'ADMIN', 'admin-1');
    expect(sync.execute).toHaveBeenCalled();
  });

  it('records a successful fixture refresh', async () => {
    prisma.jobRun.findFirst.mockResolvedValue(null);
    prisma.jobRun.create.mockResolvedValue({ id: 'run-3', job: 'FIXTURE_SYNC' });
    prisma.jobRun.update.mockResolvedValue({ id: 'run-3', status: 'SUCCESS' });
    sync.executeFixtures.mockResolvedValue({ competitions: 2, matches: 20 });

    await expect(service.run('FIXTURE_SYNC', 'CRON')).resolves.toEqual({
      id: 'run-3',
      status: 'SUCCESS',
    });
    expect(sync.executeFixtures).toHaveBeenCalled();
    expect(prisma.jobRun.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          job: { in: ['CATALOG_SYNC', 'FIXTURE_SYNC'] },
        }),
      }),
    );
  });
});
