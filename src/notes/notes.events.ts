import { Injectable, type MessageEvent, type OnModuleDestroy } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { fromEvent, interval, map, merge, type Observable, Subject, takeUntil, timer } from 'rxjs';
import type { Note } from '../database/schema.js';

type NoteEvent =
    | { type: 'note.created' | 'note.updated'; data: Note }
    | { type: 'note.deleted'; data: { id: string } };

@Injectable()
export class NotesEvents implements OnModuleDestroy {
    private readonly shutdown = new Subject<void>();

    constructor(private readonly emitter: EventEmitter2) { }

    publish(type: NoteEvent['type'], note: Note) {
        const event: NoteEvent = type === 'note.deleted'
            ? { type, data: { id: note.id } }
            : { type, data: note };
        // Route by the owner returned by the database, never by a client-supplied id.
        this.emitter.emit(this.channel(note.ownerId), event);
    }

    stream(ownerId: string, expiresAt: Date): Observable<MessageEvent> {
        // fromEvent removes this connection's listener when Nest unsubscribes.
        const changes = fromEvent<NoteEvent>(this.emitter, this.channel(ownerId));
        const heartbeat = interval(15_000).pipe(map(() => ({ comment: 'keep-alive' })));

        return merge(changes, heartbeat).pipe(
            takeUntil(timer(expiresAt)),
            takeUntil(this.shutdown),
        );
    }

    onModuleDestroy() {
        this.shutdown.next();
        this.shutdown.complete();
    }

    private channel(ownerId: string) {
        return 'notes:' + ownerId;
    }
}
