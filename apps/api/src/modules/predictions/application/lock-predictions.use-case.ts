import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class LockPredictionsUseCase {
  private readonly logger = new Logger(LockPredictionsUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  async execute(): Promise<number> {
    const result = await this.prisma.prediction.updateMany({
      where: {
        status: 'OPEN',
        deadline: { lte: new Date() },
      },
      data: { status: 'LOCKED' },
    });
    if (result.count > 0) {
      this.logger.log(`Locked ${result.count} predictions past deadline`);
    }
    return result.count;
  }
}
