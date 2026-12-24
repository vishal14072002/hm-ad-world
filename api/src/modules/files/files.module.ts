import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsString, IsUrl } from 'class-validator';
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

export class CreateFileLinkDto {
  @Type(() => Number) @IsInt() projectId: number;
  @IsString() name: string;
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }) url: string;
}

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
    return files.map((f) => {
      const isLink = f.mimeType === 'google-drive-link';
      return {
        id: f.id,
        name: f.name,
        projectId: f.projectId,
        projectName: f.project.name,
        uploadedBy: f.uploader.name,
        sizeBytes: Number(f.sizeBytes),
        isLink,
        url: isLink ? f.storagePath : null,
        createdAt: f.createdAt.toISOString(),
      };
    });
  }

  async addDriveLink(req: any, dto: CreateFileLinkDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Enter a name for the file or folder.');
    const rec = await this.prisma.fileAsset.create({
      data: {
        name,
        projectId: dto.projectId,
        uploadedBy: req.user.id,
        sizeBytes: BigInt(0),
        mimeType: 'google-drive-link',
        storagePath: dto.url.trim(),
      },
      include: { project: { select: { id: true, name: true } }, uploader: { select: { id: true, name: true } } },
    });
    await this.prisma.activityLog.create({
      data: {
        actorId: req.user.id,
        actorName: req.user.name,
        action: `linked Google Drive item "${name}" on ${rec.project.name}`,
        entityType: 'File',
        entityId: rec.id,
      },
    });
    return {
      id: rec.id,
      name: rec.name,
      projectId: rec.projectId,
      projectName: rec.project.name,
      uploadedBy: rec.uploader.name,
      sizeBytes: 0,
      isLink: true,
      url: rec.storagePath,
      createdAt: rec.createdAt.toISOString(),
    };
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

  async remove(req: any, id: number) {
    const existing = await this.prisma.fileAsset.findUniqueOrThrow({ where: { id } });
    await this.prisma.fileAsset.delete({ where: { id } });
    await this.prisma.activityLog.create({
      data: {
        actorId: req.user.id,
        actorName: req.user.name,
        action: `removed file "${existing.name}"`,
        entityType: 'File',
        entityId: id,
      },
    });
    return { ok: true };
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

  @Post('link')
  @RequirePermission('files.upload')
  addLink(@Req() req: any, @Body() dto: CreateFileLinkDto) {
    return this.filesService.addDriveLink(req, dto);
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

  @Delete(':id')
  @RequirePermission('files.upload')
  remove(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.filesService.remove(req, id);
  }

  @Get(':id/download')
  @RequirePermission('files.view')
  async download(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const file = await this.filesService.getById(id);
    if (file.mimeType === 'google-drive-link') {
      return res.redirect(file.storagePath);
    }
    return res.download(path.resolve(file.storagePath), file.name);
  }
}

@Module({ providers: [FilesService], controllers: [FilesController] })
export class FilesModule {}
