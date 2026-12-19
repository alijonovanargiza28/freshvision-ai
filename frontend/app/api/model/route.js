export const dynamic = 'force-dynamic';
export async function GET() {
  try { const r = await fetch(`${process.env.AI_SERVICE_URL || 'http://127.0.0.1:8100'}/model/info`, {cache:'no-store', signal: AbortSignal.timeout(3000)}); if (!r.ok) throw Error(); return Response.json(await r.json()); }
  catch { return Response.json({available:false, version:'unavailable', supportedClasses:[], reason:'AI service unavailable'}, {status:503}); }
}
