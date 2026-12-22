import { Module } from "@nestjs/common";
import { NotesController } from "./notes.controller.js";
import { NotesService } from "./notes.service.js";
import { NotesEvents } from './notes.events.js';

@Module({
    controllers: [NotesController],
    providers: [NotesService, NotesEvents],
    exports: [NotesService]
})
export class NotesModule { }
