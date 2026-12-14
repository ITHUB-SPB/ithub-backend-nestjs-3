import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    Param,
    Patch,
    Post,
} from '@nestjs/common';

import { NotesService } from './notes.service.js';
import { noteId, createNoteSchema, updateNoteSchema, type CreateNoteDto, type UpdateNoteDto } from './notes.schema.js'

@Controller('notes')
export class NotesController {
    constructor(private readonly notesService: NotesService) { }

    @Get()
    findAll() {
        return this.notesService.findAll();
    }

    @Get(':id')
    findOne(@Param('id', noteId) id: string) {
        return this.notesService.findOne(id);
    }

    @Post()
    create(@Body({ schema: createNoteSchema }) dto: CreateNoteDto) {
        return this.notesService.create(dto);
    }

    @Patch(':id')
    update(@Param('id', noteId) id: string, @Body({ schema: updateNoteSchema }) dto: UpdateNoteDto) {
        return this.notesService.update(id, dto);
    }

    @Delete(':id')
    @HttpCode(204)
    remove(@Param('id', noteId) id: string) {
        this.notesService.remove(id);
    }
}