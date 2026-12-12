import {generateRoomPass, ROOM_ASPECTS} from '../../src/room/gemini.js';

// Development-only, same-origin access to the developer's GEMINI_API_KEY.
export function localRoomMapping(key) {
 return {
  name:'drawlings-room-mapping',
  configureServer(server) {
   server.middlewares.use('/api/room-map', async (request, response) => {
    const send = (status, body) => {
     response.statusCode = status;
     response.setHeader('Content-Type', 'application/json');
     response.setHeader('Cache-Control', 'no-store');
     response.end(JSON.stringify(body));
    };
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress)) {
     return send(403, {error:'Add a Gemini API key on this device to map your photo.'});
    }
    if (request.method === 'GET') return send(200, {configured:!!key});
    if (request.method !== 'POST') {
     response.setHeader('Allow', 'GET, POST');
     return send(405, {error:'Use POST to map a room photo.'});
    }
    const byok = request.headers['x-gemini-api-key'];
    const credential = (typeof byok === 'string' && byok.trim()) || key;
    if (!credential) return send(401, {error:'Add a Gemini API key to map your photo, or play with a simple floor.'});
    if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) {
     return send(415, {error:'Send a JSON image request.'});
    }
    const origin = request.headers.origin;
    if (origin && !['http://', 'https://'].some(protocol => origin === protocol + request.headers.host)) {
     return send(403, {error:'Open My Room on this device to map a photo.'});
    }
    const chunks = [];
    let size = 0;
    try {
     for await (const chunk of request.iterator({destroyOnReturn:false})) {
      size += chunk.length;
      if (size > 2_000_000) return send(413, {error:'This room photo is too large.'});
      chunks.push(chunk);
     }
     const input = JSON.parse(Buffer.concat(chunks).toString());
     if (!['depth','normals','objects'].includes(input?.pass) || typeof input.image !== 'string' ||
         !ROOM_ASPECTS.includes(input.aspectRatio)) {
      return send(400, {error:'Send a room photo, aspect ratio and mapping pass.'});
     }
     const controller = new AbortController();
     response.once('close', () => controller.abort());
     const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(input.pass === 'objects' ? 210_000 : 125_000)]);
     try {
      const map = await generateRoomPass(input.pass, input, credential, signal);
      send(200, {map});
     } catch (error) {
      if (!controller.signal.aborted) send(502, {error:signal.aborted ? 'Mapping took too long. Try again.' : error.message});
     }
    } catch {
     send(400, {error:'Send a valid JSON image request.'});
    }
   });
  },
 };
}
