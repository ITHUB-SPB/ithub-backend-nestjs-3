import { Module } from '@nestjs/common';
import { LocalDisk, StorageModule } from '@nestjs/storage';
import { resolve } from 'node:path';
import { FilesController } from './files.controller.js';

@Module({
    imports: [
        StorageModule.forRoot({
            disks: { private: new LocalDisk({ root: resolve('uploads') }) },
        }),
    ],
    controllers: [FilesController],
})
export class FilesModule {}
