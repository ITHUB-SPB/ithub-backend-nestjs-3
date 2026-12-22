import { ConflictException, Injectable } from '@nestjs/common';
import { Locks } from '@nestjs/locks';
import { NotesEvents } from './notes.events.js';

import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq, asc, and } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { notes, type Note } from '../database/schema.js';
import { type CreateNoteDto, type UpdateNoteDto, type ListNotesQuery } from './notes.schema.js';


@Injectable()
export class NotesService {
    constructor(
        @InjectDrizzle()
        private readonly db: NodePgDatabase,
        private readonly events: NotesEvents,
        private readonly locks: Locks,
    ) { }

    findAll(ownerId: string, { limit, offset }: ListNotesQuery): Promise<Note[]> {
        return this.db
            .select()
            .from(notes)
            .where(eq(notes.ownerId, ownerId))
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
            .values({ ...dto, ownerId })
            .returning();

        if (note) this.events.publish('note.created', note);

        return note ?? null
    }

    update(ownerId: string, id: string, dto: UpdateNoteDto): Promise<Note | null> {
        return this.withNoteLock(ownerId, id, async () => {
            const [note] = await this.db
                .update(notes)
                .set({ ...dto, updatedAt: new Date() })
                .where(this.owned(ownerId, id))
                .returning();

            if (note) this.events.publish('note.updated', note);
            return note ?? null;
        });
    }

    remove(ownerId: string, id: string): Promise<boolean> {
        return this.withNoteLock(ownerId, id, async () => {
            const [note] = await this.db
                .delete(notes)
                .where(this.owned(ownerId, id))
                .returning();

            if (note) this.events.publish('note.deleted', note);
            return Boolean(note);
        });
    }

    private async withNoteLock<T>(ownerId: string, id: string, action: () => Promise<T>): Promise<T> {
        // PATCH and DELETE share the key. Keep the lock through event publication.
        const lock = await this.locks.acquire(`note:${ownerId}:${id.toLowerCase()}`);
        if (!lock) throw new ConflictException('This note is being modified. Retry the request.');

        try {
            return await action();
        } finally {
            await lock.release();
        }
    }

    private owned(ownerId: string, id: string) {
        return and(eq(notes.id, id), eq(notes.ownerId, ownerId));
    }
}
