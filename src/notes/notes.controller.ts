import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    Param,
    Patch,
    Post,
    Query,
    NotFoundException
} from '@nestjs/common';

import { NotesService } from './notes.service.js';
import {
    noteId,
    createNoteSchema,
    updateNoteSchema,
    listNotesQuerySchema,
    type CreateNoteDto,
    type UpdateNoteDto,
    type ListNotesQuery
} from './notes.schema.js'

@Controller('notes')
export class NotesController {
    constructor(private readonly notesService: NotesService) { }

    @Get()
    findAll(@Query({ schema: listNotesQuerySchema }) query: ListNotesQuery) {
        return this.notesService.findAll(query);
    }

    @Get(':id')
    async findOne(@Param('id', noteId) id: string) {
        const note = await this.notesService.findOne(id);
        if (!note) {
            throw new NotFoundException()
        }
        return note
    }

    @Post()
    async create(@Body({ schema: createNoteSchema }) dto: CreateNoteDto) {
        const createdNote = await this.notesService.create(dto);
        if (!createdNote) {
            throw new NotFoundException()
        }
        return createdNote
    }

    @Patch(':id')
    async update(@Param('id', noteId) id: string, @Body({ schema: updateNoteSchema }) dto: UpdateNoteDto) {
        const updatedNote = await this.notesService.update(id, dto);
        if (!updatedNote) {
            throw new NotFoundException()
        }
        return updatedNote
    }

    @Delete(':id')
    @HttpCode(204)
    async remove(@Param('id', noteId) id: string) {
        const isRemoved = await this.notesService.remove(id);
        if (!isRemoved) {
            throw new NotFoundException()
        }
    }
}