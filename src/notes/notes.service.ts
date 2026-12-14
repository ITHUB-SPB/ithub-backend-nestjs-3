import { randomUUID } from 'node:crypto';
import {
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { type CreateNoteDto, type UpdateNoteDto } from './notes.schema.js';
import type { Note } from '../database/schema.js';

@Injectable()
export class NotesService {
    private readonly notes = new Map<string, Note>();

    findAll(): Note[] {
        return [...this.notes.values()];
    }

    findOne(id: string): Note {
        const note = this.notes.get(id);
        if (!note) {
            throw new NotFoundException();
        }
        return note;
    }

    create(dto: CreateNoteDto): Note {
        const now = new Date();
        const note: Note = { id: randomUUID(), ...dto, createdAt: now, updatedAt: now };
        this.notes.set(note.id, note);
        return note;
    }

    update(id: string, dto: UpdateNoteDto): Note {
        const note = this.findOne(id);
        Object.assign(note, dto, { updatedAt: new Date() });
        return note;
    }

    remove(id: string): void {
        if (!this.notes.delete(id)) {
            throw new NotFoundException();
        }
    }
}