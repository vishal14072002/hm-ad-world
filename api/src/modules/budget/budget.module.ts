import { Body, Controller, Get, Injectable, Module, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { IsInt, IsString, Min } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

class SetBudgetDto {
  @IsInt() @Min(1) amountRupees: number;
}

class AddExpenseDto {
  @IsString() note: string;
  @IsInt() @Min(1) amountRupees: number;
}

@Injectable()
export class BudgetService {
  constructor(private prisma: PrismaService) {}

  async list(projectId?: number) {
    const projects = await this.prisma.project.findMany({
      where: projectId ? { id: projectId } : {},
      include: { expenses: true },
      orderBy: { name: 'asc' },
    });
    return projects.map((p) => {
      const budgetRupees = Number(p.budgetPaise / BigInt(100));
      const spentPaise = p.expenses.reduce((acc, e) => acc + e.amountPaise, BigInt(0));
      const spentRupees = Number(spentPaise / BigInt(100));
      const usedPct = budgetRupees > 0 ? Math.round((spentRupees / budgetRupees) * 100) : 0;
      return { projectId: p.id, projectName: p.name, budgetRupees, spentRupees, usedPct };
    });
  }

  async setBudget(projectId: number, amountRupees: number) {
    return this.prisma.project.update({
      where: { id: projectId },
      data: { budgetPaise: BigInt(amountRupees) * BigInt(100) },
    });
  }

  async addExpense(req: any, projectId: number, dto: AddExpenseDto) {
    const project = await this.prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    const exp = await this.prisma.expense.create({
      data: {
        projectId,
        note: dto.note,
        amountPaise: BigInt(dto.amountRupees) * BigInt(100),
        createdBy: req.user.id,
      },
    });
    await this.prisma.activityLog.create({
      data: {
        actorId: req.user.id,
        actorName: req.user.name,
        action: `logged ₹${dto.amountRupees.toLocaleString('en-IN')} expense on ${project.name}: ${dto.note}`,
        entityType: 'Expense',
        entityId: exp.id,
      },
    });
    return exp;
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('budget')
export class BudgetController {
  constructor(private budget: BudgetService) {}

  @Get()
  @RequirePermission('budget.view')
  list(@Query('projectId') projectId?: string) {
    return this.budget.list(projectId ? Number(projectId) : undefined);
  }

  @Put(':projectId')
  @RequirePermission('budget.edit')
  setBudget(@Param('projectId', ParseIntPipe) projectId: number, @Body() dto: SetBudgetDto) {
    return this.budget.setBudget(projectId, dto.amountRupees);
  }

  @Post(':projectId/expenses')
  @RequirePermission('budget.edit')
  addExpense(@Req() req: any, @Param('projectId', ParseIntPipe) projectId: number, @Body() dto: AddExpenseDto) {
    return this.budget.addExpense(req, projectId, dto);
  }
}

@Module({ providers: [BudgetService], controllers: [BudgetController] })
export class BudgetModule {}
