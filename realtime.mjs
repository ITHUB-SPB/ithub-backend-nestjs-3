// Run against a local development database. Creates two test accounts.
import { io } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const url = 'http://127.0.0.1:' + (process.env.PORT || 3000);
const sockets = [];

async function api(path, method, data, token) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (data) headers['Content-Type'] = 'application/json';
    const response = await fetch(url + path, {
        method, headers, body: JSON.stringify(data), signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(method + ' ' + path + ': ' + response.status);
    if (response.status !== 204) return response.json();
}

async function register() {
    const result = await api('/auth/sign-up', 'POST', {
        email: randomUUID() + '@example.com', password: randomUUID()
    });
    assert.ok(result.accessToken);
    return result.accessToken;
}

async function connect(token, reject = false) {
    const socket = io(url + '/notes', {
        transports: ['websocket'], auth: { token }, reconnection: false, forceNew: true
    });
    sockets.push(socket);
    const [error] = await Promise.race([
        once(socket, 'connect', { signal: AbortSignal.timeout(6000) }),
        once(socket, 'connect_error', { signal: AbortSignal.timeout(6000) })
    ]);
    if (reject) assert.equal(error?.message, 'Unauthorized');
    else if (error) throw error;
    return socket;
}

try {
    await connect('invalid', true);
    const token = await register();
    const owner = await connect(token);
    const other = await connect(await register());
    const unexpected = [];
    other.onAny(event => unexpected.push(event));

    async function check(event, method, path, data) {
        const [[message], result] = await Promise.all([
            once(owner, event, { signal: AbortSignal.timeout(5000) }),
            api(path, method, data, token)
        ]);
        if (result) assert.equal(message.id, result.id);
        console.log(event, message);
        return message;
    }

    const note = await check('note:created', 'POST', '/notes', { title: 'Realtime', body: 'Hello' });
    const path = '/notes/' + note.id;
    const updated = await check('note:updated', 'PATCH', path, { title: 'Updated' });
    assert.equal(updated.title, 'Updated');
    const deleted = await check('note:deleted', 'DELETE', path);
    assert.equal(deleted.id, note.id);
    await new Promise(resolve => setTimeout(resolve, 300));
    assert.ok(other.connected);
    assert.deepEqual(unexpected, []);
    console.log('OK: 3 events, invalid token rejected, no events for the other user');
} finally {
    for (const socket of sockets) socket.disconnect();
}
