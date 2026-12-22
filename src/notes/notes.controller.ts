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
    Sse,
    UnauthorizedException,
    NotFoundException
} from '@nestjs/common';
import { CurrentSession, CurrentUser, type JwtClaims } from '@nestjs/authentication';

import { ApiProduces, ApiOperation } from '@nestjs/swagger';
import { NotesEvents } from './notes.events.js';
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
    constructor(
        private readonly notesService: NotesService,
        private readonly events: NotesEvents,
    ) { }

    @Get()
    findAll(@CurrentUser('id') userId: string, @Query({ schema: listNotesQuerySchema }) query: ListNotesQuery) {
        return this.notesService.findAll(userId, query);
    }

    @Sse('events')
    @ApiOperation({ summary: 'Stream changes to the current user’s notes' })
    @ApiProduces('text/event-stream')
    stream(@CurrentUser('id') userId: string, @CurrentSession() session: JwtClaims) {
        if (!session?.exp || session.exp * 1000 <= Date.now()) {
            throw new UnauthorizedException();
        }
        return this.events.stream(userId, new Date(session.exp * 1000));
    }

    @Get(':id')
    async findOne(@CurrentUser('id') userId: string, @Param('id', noteId) id: string) {
        const note = await this.notesService.findOne(userId, id);
        if (!note) {
            throw new NotFoundException()
        }
        return note
    }

    @Post()
    async create(@CurrentUser('id') userId: string, @Body({ schema: createNoteSchema }) dto: CreateNoteDto) {
        const createdNote = await this.notesService.create(userId, dto);
        if (!createdNote) {
            throw new NotFoundException()
        }
        return createdNote
    }

    @Patch(':id')
    async update(@CurrentUser('id') userId: string, @Param('id', noteId) id: string, @Body({ schema: updateNoteSchema }) dto: UpdateNoteDto) {
        const updatedNote = await this.notesService.update(userId, id, dto);
        if (!updatedNote) {
            throw new NotFoundException()
        }
        return updatedNote
    }

    @Delete(':id')
    @HttpCode(204)
    async remove(@CurrentUser('id') userId: string, @Param('id', noteId) id: string) {
        const isRemoved = await this.notesService.remove(userId, id);
        if (!isRemoved) {
            throw new NotFoundException()
        }
    }
}
