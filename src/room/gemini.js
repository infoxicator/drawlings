const MODEL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent';
const RASTER = /^image\/(png|jpeg|webp)$/;
export const MAP_NEAR = .5;
export const MAP_FAR = 12;
export const ROOM_ASPECTS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const ALIGN = 'Use the exact source framing, aspect ratio and pixel alignment. Preserve silhouettes and never crop, pan, pad, add labels or include the original image in the output. ';
const prompts = {
 depth: ALIGN + 'Return only a linear, metric camera-Z depth map as a flat RGB grayscale image. Encode distance D in meters as grayscale clamp((12 - D) / 11.5, 0, 1), white = nearest (0.5 m), mid gray = 6.25 m, black = farthest (12 m). Scale using typical real indoor furniture dimensions. No artistic shading.',
 normals: ALIGN + 'Return only the RGB surface normal map. Encode unit normals as (N+1)/2 with R = camera right, G = up, B = toward camera. Level floor and horizontal seats are bright green (#80ff80), a facing wall is blue (#8080ff). Do not draw lighting or texture.',
 objects: ALIGN + 'Split 6 to 12 significant pieces of furniture, cushions, lamps and toys into separate, semantically named SVG groups. Include a full-frame inpainted layer-background. Use alpha-transparent PNG cutouts at their original bounds. Preserve all object locations and use short English object names in the group IDs.',
};

export async function generateRoomPass(pass, {image, aspectRatio}, apiKey, signal) {
 const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z\d+/]+=*)$/.exec(image);
 if (!match || !Object.hasOwn(prompts, pass)) throw new Error('Choose a room photo first.');
 const layered = pass === 'objects';
 const response = await fetch(MODEL, {
  method:'POST',
  signal,
  headers:{'Content-Type':'application/json', 'x-goog-api-key':apiKey},
  body:JSON.stringify({
   contents:[{parts:[{inlineData:{mimeType:match[1], data:match[2]}}, {text:prompts[pass]}]}],
   generationConfig:{
    responseModalities:layered ? ['TEXT', 'IMAGE'] : ['IMAGE'],
    imageConfig:{imageSize:'1K', aspectRatio, ...(layered && {task:'SVG_LAYERING'})},
   },
  }),
 });
 if (!response.ok) {
  await response.body?.cancel();
  if ([400, 401, 403].includes(response.status)) throw new Error('Nano Banana couldn’t use this photo or API key. Check the key and try again.');
  if (response.status === 429) throw new Error('Nano Banana is busy or your key has reached its limit. Try again later.');
  throw new Error('Nano Banana is unavailable right now. Try again in a moment.');
 }
 const payload = await response.json();
 const parts = payload.candidates?.flatMap(candidate => candidate.content?.parts ?? []) ?? [];
 const result = parts.find(({thought, inlineData}) => !thought && inlineData?.data &&
  (layered ? inlineData.mimeType === 'image/svg+xml' : RASTER.test(inlineData.mimeType)));
 if (!result) throw new Error('Nano Banana couldn’t read the room. Try a well-lit, level photo.');
 return `data:${result.inlineData.mimeType};base64,${result.inlineData.data}`;
}
