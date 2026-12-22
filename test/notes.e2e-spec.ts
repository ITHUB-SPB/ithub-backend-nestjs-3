
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PasswordHasher } from '@nestjs/authentication';
import { getDrizzleToken } from '@nestjs/drizzle';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Locks } from '@nestjs/locks';
import { NotesEvents } from '../src/notes/notes.events.js';
import { openStream } from './sse-client.js';
import { AppModule } from '../src/app.module.js';

describe('Notes API (e2e)', () => {
    const pglite = new PGlite(); // PostgreSQL in-process: no server to start
    let app: NestNodeApplication;

    beforeAll(async () => {
        const db = drizzle({ client: pglite });
        await migrate(db, { migrationsFolder: fileURLToPath(new URL('../src/database/migrations', import.meta.url)) });
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
            .overrideProvider(getDrizzleToken())
            .useValue(db)
            // scrypt at the default cost takes 128 MiB and a few hundred ms per hash.
            .overrideProvider(PasswordHasher)
            .useValue(new PasswordHasher({ logN: 10 }))
            .compile();
        app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
        await app.listen(0, '127.0.0.1');
    }, 30_000);

    afterAll(async () => {
        await app.close();
        await pglite.close();
    });

    async function signUp(email: string) {
        const res = await app.inject({
            method: 'POST',
            url: '/auth/sign-up',
            payload: { email, password: 'correct horse battery' },
        });
        expect(res.statusCode).toBe(201);
        return res.json<{ accessToken: string; refreshToken: string }>();
    }

    it('rejects requests without a token', async () => {
        const res = await app.inject({ method: 'GET', url: '/notes' });
        expect(res.statusCode).toBe(401);
    });

    it('creates, updates and lists notes for their owner only', async () => {
        const ada = await signUp('ada@example.com');
        const bob = await signUp('bob@example.com');
        const asAda = { authorization: `Bearer ${ada.accessToken}` };
        const asBob = { authorization: `Bearer ${bob.accessToken}` };

        const created = await app.inject({
            method: 'POST',
            url: '/notes',
            headers: asAda,
            payload: { title: 'Buy milk', body: '2 litres' },
        });
        expect(created.statusCode).toBe(201);
        const { id } = created.json<{ id: string }>();

        const nulled = await app.inject({ method: 'PATCH', url: `/notes/${id}`, headers: asAda, payload: { title: null } });
        expect(nulled.statusCode).toBe(400);

        const renamed = await app.inject({ method: 'PATCH', url: `/notes/${id}`, headers: asAda, payload: { title: 'Buy oat milk' } });
        expect(renamed.json()).toMatchObject({ title: 'Buy oat milk', body: '2 litres' });

        const stolen = await app.inject({ method: 'GET', url: `/notes/${id}`, headers: asBob });
        expect(stolen.statusCode).toBe(404);
        const bobsList = await app.inject({ method: 'GET', url: '/notes', headers: asBob });
        expect(bobsList.json()).toEqual([]);
    });

    it('rotates refresh tokens and revokes the family on reuse', async () => {
        const { refreshToken } = await signUp('carol@example.com');
        const refresh = (token: string) =>
            app.inject({ method: 'POST', url: '/auth/token/refresh', payload: { refreshToken: token } });

        const first = await refresh(refreshToken);
        expect(first.statusCode).toBe(200);
        const successor = first.json<{ refreshToken: string }>().refreshToken;

        expect((await refresh(refreshToken)).statusCode).toBe(401); // reused: the family is revoked
        expect((await refresh(successor)).statusCode).toBe(401);
    });

    it('protects the SSE endpoint with the same bearer authentication', async () => {
        const res = await fetch(await app.getUrl() + '/notes/events', { signal: AbortSignal.timeout(3000) });
        expect(res.status).toBe(401);
    });

    it('streams only successful changes to both tabs of the owner, then unsubscribes', async () => {
        const alice = await signUp('sse-alice@example.com');
        const bob = await signUp('sse-bob@example.com');
        const asAlice = { authorization: 'Bearer ' + alice.accessToken };
        const asBob = { authorization: 'Bearer ' + bob.accessToken };
        const url = await app.getUrl() + '/notes/events';
        const client = new AbortController();
        const emitter = app.get(EventEmitter2);
        let channel = '';
        try {
            const first = await openStream(url, alice.accessToken, client.signal);
            const second = await openStream(url, alice.accessToken, client.signal);
            const other = await openStream(url, bob.accessToken, client.signal);
            const create = (headers: typeof asAlice, title: string) =>
                app.inject({ method: 'POST', url: '/notes', headers, payload: { title } });

            const created = await create(asAlice, 'План на день');
            expect(created.statusCode).toBe(201);
            const note = created.json<{ id: string; ownerId: string }>();
            channel = 'notes:' + note.ownerId;
            expect(emitter.listenerCount(channel)).toBe(2);
            for (const read of [first, second]) {
                expect(await read()).toEqual({ type: 'note.created', data: note });
            }

            const path = '/notes/' + note.id;
            const patch = (headers: typeof asAlice, title: string) =>
                app.inject({ method: 'PATCH', url: path, headers, payload: { title } });
            expect((await patch(asBob, 'forbidden')).statusCode).toBe(404);
            expect((await patch(asAlice, '')).statusCode).toBe(400);

            // Hold the exact key to exercise both conflicts without relying on timing.
            await app.get(Locks).withLock('note:' + note.ownerId + ':' + note.id, async () => {
                expect((await patch(asAlice, 'busy')).statusCode).toBe(409);
                const blocked = await app.inject({ method: 'DELETE', url: path, headers: asAlice });
                expect(blocked.statusCode).toBe(409);
            });
            const updated = await patch(asAlice, 'Готово');
            expect(updated.statusCode).toBe(200);
            const removed = await app.inject({ method: 'DELETE', url: path, headers: asAlice });
            expect(removed.statusCode).toBe(204);

            // Any stray message from the other account or a failed write breaks this order.
            const bobsNote = await create(asBob, 'Private');
            expect(await other()).toEqual({ type: 'note.created', data: bobsNote.json() });
            for (const read of [first, second]) {
                expect(await read()).toEqual({ type: 'note.updated', data: updated.json() });
                expect(await read()).toEqual({ type: 'note.deleted', data: { id: note.id } });
            }
        } finally {
            client.abort();
        }
        await vi.waitFor(() => expect(emitter.listenerCount(channel)).toBe(0));
    }, 10_000);

    it('stops listening when the access token expires', async () => {
        const events = app.get(NotesEvents);
        const emitter = app.get(EventEmitter2);
        vi.useFakeTimers();
        try {
            const connection = events.stream('test-user', new Date(Date.now() + 20_000));
            const messages: unknown[] = [];
            const subscription = connection.subscribe(event => messages.push(event));
            vi.advanceTimersByTime(15_000);
            expect(messages).toEqual([{ comment: 'keep-alive' }]);
            vi.advanceTimersByTime(5_000);
            expect(subscription.closed).toBe(true);
            expect(emitter.listenerCount('notes:test-user')).toBe(0);
        } finally {
            vi.useRealTimers();
        }
    });
});
