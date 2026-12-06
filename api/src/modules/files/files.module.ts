import { Body, Controller, Get, Injectable, Module, Param, ParseIntPipe, Post, Query, Req, Res, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { Response } from 'express';
import * as path from 'path';
import * as fs from 'fs';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

const uploadDir = process.env.UPLOAD_DIR || './uploads';
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

@Injectable()
export class FilesService {
  constructor(private prisma: PrismaService) {}

  async list(query: any) {
    const files = await this.prisma.fileAsset.findMany({
      where: {
        ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
        ...(query.projectId ? { projectId: Number(query.projectId) } : {}),
        ...(query.uploadedBy ? { uploadedBy: Number(query.uploadedBy) } : {}),
      },
      include: { project: { select: { id: true, name: true } }, uploader: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return files.map((f) => ({
      id: f.id,
      name: f.name,
      projectId: f.projectId,
      projectName: f.project.name,
      uploadedBy: f.uploader.name,
      sizeBytes: Number(f.sizeBytes),
      createdAt: f.createdAt.toISOString(),
    }));
  }

  async recordUploads(req: any, projectId: number, files: Express.Multer.File[]) {
    const created: Array<{ id: number; name: string }> = [];
    for (const f of files) {
      const rec = await this.prisma.fileAsset.create({
        data: {
          name: f.originalname,
          projectId,
          uploadedBy: req.user.id,
          sizeBytes: BigInt(f.size),
          mimeType: f.mimetype,
          storagePath: f.path,
        },
      });
      await this.prisma.activityLog.create({
        data: { actorId: req.user.id, actorName: req.user.name, action: `uploaded ${f.originalname}`, entityType: 'File', entityId: rec.id },
      });
      created.push({ id: rec.id, name: rec.name });
    }
    return created;
  }

  async getById(id: number) {
    return this.prisma.fileAsset.findUniqueOrThrow({ where: { id } });
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('files')
export class FilesController {
  constructor(private filesService: FilesService) {}

  @Get()
  @RequirePermission('files.view')
  list(@Query() query: any) {
    return this.filesService.list(query);
  }

  @Post('upload')
  @RequirePermission('files.upload')
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      storage: diskStorage({
        destination: uploadDir,
        filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
      }),
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  upload(@Req() req: any, @Body('projectId') projectId: string, @UploadedFiles() files: Express.Multer.File[]) {
    return this.filesService.recordUploads(req, Number(projectId), files || []);
  }

  @Get(':id/download')
  @RequirePermission('files.view')
  async download(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const file = await this.filesService.getById(id);
    return res.download(path.resolve(file.storagePath), file.name);
  }
}

@Module({ providers: [FilesService], controllers: [FilesController] })
export class FilesModule {}
