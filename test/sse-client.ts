// Use an HTTP stream: app.inject() normally buffers the response until it ends.
export async function openStream(url: string, token: string, signal: AbortSignal) {
    const res = await fetch(url, {
        headers: { authorization: 'Bearer ' + token, accept: 'text/event-stream' },
        signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    // A network chunk can end in the middle of a frame or contain multiple events.
    return async function nextEvent() {
        for (;;) {
            const boundary = buffer.indexOf('\n\n');
            if (boundary === -1) {
                const { done, value } = await reader.read();
                if (done) throw new Error('SSE stream ended before the expected event');
                buffer = (buffer + decoder.decode(value, { stream: true })).replaceAll('\r\n', '\n');
                continue;
            }
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            const type = /^event: (.+)$/m.exec(frame)?.[1];
            const data = /^data: (.+)$/m.exec(frame)?.[1];
            if (data) return { type, data: JSON.parse(data) };
        }
    };
}
