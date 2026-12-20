import { JwtVerifier } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { WebSocketGateway, WebSocketServer, type OnGatewayInit } from '@nestjs/websockets';
import type { Namespace } from 'socket.io';
import type { Note } from '../database/schema.js';
import { UsersRepository } from '../users/users.repository.js';

@WebSocketGateway({ namespace: '/notes', transports: ['websocket'] })
export class NotesGateway implements OnGatewayInit {
    @WebSocketServer()
    private server!: Namespace;

    constructor(private config: ConfigService, private users: UsersRepository) {}

    afterInit(server: Namespace) {
        const verifier = new JwtVerifier({
            key: this.config.getOrThrow<string>('JWT_SECRET'),
            issuer: 'notes-api',
            audience: 'notes-api',
        });

        server.use(async (socket, next) => {
            try {
                const token = socket.handshake.auth?.token;
                if (typeof token !== 'string') throw new Error();
                const { sub, exp } = await verifier.verify(token);
                if (!sub || !exp || !await this.users.findById(sub)) throw new Error();
                const remaining = exp * 1000 - Date.now();
                if (remaining <= 0) throw new Error();
                socket.data.ownerId = sub;
                socket.data.remaining = remaining;
            } catch {
                return next(new Error('Unauthorized'));
            }
            next();
        });

        server.on('connection', socket => {
            socket.join('owner:' + socket.data.ownerId);
            const timer = setTimeout(() => socket.disconnect(true), socket.data.remaining);
            socket.once('disconnect', () => clearTimeout(timer));
        });
    }

    publish(event: 'note:created' | 'note:updated' | 'note:deleted', note: Note) {
        const data = event === 'note:deleted' ? { id: note.id } : note;
        this.server.to('owner:' + note.ownerId).emit(event, data);
    }
}
