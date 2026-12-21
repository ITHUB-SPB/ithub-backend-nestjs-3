import {
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq, asc, and } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { notes, type Note } from '../database/schema.js';
import { type CreateNoteDto, type UpdateNoteDto, type ListNotesQuery } from './notes.schema.js';


@Injectable()
export class NotesService {
    constructor(
        @InjectDrizzle()
        private readonly db: NodePgDatabase
    ) { }

    findAll(ownerId: string, { limit, offset }: ListNotesQuery): Promise<Note[]> {
        return this.db
            .select()
            .from(notes)
            .where(eq(notes.authorId, ownerId))
            .orderBy(desc(notes.createdAt), asc(notes.title))
            .limit(limit)
            .offset(offset)
    }

    async findOne(ownerId: string, id: string): Promise<Note | null> {
        const [note] = await this.db
            .select()
            .from(notes)
            .where(this.owned(ownerId, id))
            .limit(1)

        return note ?? null
    }

    async create(ownerId: string, dto: CreateNoteDto): Promise<Note | null> {
        const [note] = await this.db
            .insert(notes)
            .values({
                title: dto.title,
                content: dto.body, 
                authorId: ownerId,
            })
            .returning()

        return note ?? null
    }

    async update(ownerId: string, id: string, dto: UpdateNoteDto): Promise<Note | null> {
        const [note] = await this.db
            .update(notes)
            .set({ ...dto, updatedAt: new Date() })
            .where(this.owned(ownerId, id))
            .returning()

        return note ?? null
    }

    async remove(ownerId: string, id: string): Promise<boolean> {
        const [deletedNote] = await this.db
            .delete(notes)
            .where(this.owned(ownerId, id))
            .returning()

        return Boolean(deletedNote)
    }

    private owned(ownerId: string, id: string) {
        return and(eq(notes.id, id), eq(notes.authorId, ownerId));
    }
}