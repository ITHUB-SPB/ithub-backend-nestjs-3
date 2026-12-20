import { NotesGateway } from './notes.gateway.js';
import { UsersModule } from '../users/users.module.js';
import { Module } from "@nestjs/common";
import { NotesController } from "./notes.controller.js";
import { NotesService } from "./notes.service.js";

@Module({
    imports: [UsersModule],
    controllers: [NotesController],
    providers: [NotesService, NotesGateway],
    exports: [NotesService]
})
export class NotesModule { }