import {
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq, asc } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { notes, type Note } from '../database/schema.js';
import { type CreateNoteDto, type UpdateNoteDto, type ListNotesQuery } from './notes.schema.js';


@Injectable()
export class NotesService {
    constructor(
        @InjectDrizzle()
        private readonly db: NodePgDatabase
    ) { }

    findAll({ limit, offset }: ListNotesQuery): Promise<Note[]> {
        return this.db
            .select()
            .from(notes)
            .orderBy(desc(notes.createdAt), asc(notes.title))
            .limit(limit)
            .offset(offset)
    }

    async findOne(id: string): Promise<Note | null> {
        const [note] = await this.db
            .select()
            .from(notes)
            .where(eq(notes.id, id))
            .limit(1)

        return note ?? null
    }

    async create(dto: CreateNoteDto): Promise<Note | null> {
        const [note] = await this.db
            .insert(notes)
            .values(dto)
            .returning()

        return note ?? null
    }

    async update(id: string, dto: UpdateNoteDto): Promise<Note | null> {
        const [note] = await this.db
            .update(notes)
            .set({ ...dto, updatedAt: new Date() })
            .where(eq(notes.id, id))
            .returning()

        return note ?? null
    }

    async remove(id: string): Promise<boolean> {
        const [deletedNote] = await this.db
            .delete(notes)
            .where(eq(notes.id, id))
            .returning()

        return Boolean(deletedNote)
    }
}