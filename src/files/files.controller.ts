import {
    BadRequestException, Controller, Get, Header,
    NotFoundException, Param, Post, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-node';
import { StorageDisk, StorageFileNotFoundError } from '@nestjs/storage';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const fileId = { schema: z.uuid() };
const maxSize = 5 * 1024 * 1024;

@ApiTags('Files')
@Controller('files')
export class FilesController {
    constructor(private readonly disk: StorageDisk) {}

    @Post()
    @ApiConsumes('multipart/form-data')
    @ApiBody({ schema: {
        type: 'object', required: ['file'],
        properties: { file: { type: 'string', format: 'binary' } },
    } })
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: maxSize, files: 1, fields: 0 },
    }))
    async upload(
        @CurrentUser('id') owner: string,
        @UploadedFile() file?: { originalname: string; buffer: Buffer },
    ) {
        if (!file?.buffer?.length) throw new BadRequestException('Non-empty file required');
        const id = randomUUID();
        // Keep the supplied name out of the filesystem path.
        const name = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-150);
        const result = await this.disk.put(owner + '/' + id, file.buffer, {
            metadata: { name }, contentType: 'application/octet-stream',
        });
        return { id, name, size: result.size };
    }

    @Get(':id')
    @Header('Cache-Control', 'private, no-store')
    async download(@CurrentUser('id') owner: string, @Param('id', fileId) id: string) {
        try {
            const file = await this.disk.get(owner + '/' + id);
            return new StreamableFile(file.body, {
                type: 'application/octet-stream',
                length: file.size,
                disposition: 'attachment; filename="' + file.metadata.name + '"',
            });
        } catch (error) {
            if (error instanceof StorageFileNotFoundError) throw new NotFoundException();
            throw error;
        }
    }
}
