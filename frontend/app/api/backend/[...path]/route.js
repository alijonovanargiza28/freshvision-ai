export const dynamic='force-dynamic';
async function proxy(request, context) {
  const params=await context.params;
  const segments=params.path;
  if (!Array.isArray(segments) || segments.some(s=>!/^[-\w.]+$/.test(s))) return Response.json({message:'Invalid path'},{status:400});
  const url=new URL(request.url); const target=`${process.env.BACKEND_URL||'http://127.0.0.1:4100'}/api/${segments.join('/')}${url.search}`;
  const headers={}; const auth=request.headers.get('authorization'); if(auth) headers.authorization=auth;
  const type=request.headers.get('content-type'); if(type)headers['content-type']=type;
  try {
    const body=['GET','HEAD'].includes(request.method)?undefined:await request.arrayBuffer();
    if(body && body.byteLength>11000000)return Response.json({message:'Upload too large'},{status:413});
    const upstream=await fetch(target,{method:request.method,headers,body,cache:'no-store',signal:AbortSignal.timeout(65000)});
    return new Response(upstream.body,{status:upstream.status,headers:{'content-type':upstream.headers.get('content-type')||'application/json','content-disposition':upstream.headers.get('content-disposition')||'inline','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
  } catch { return Response.json({message:'Backend unavailable'},{status:503}); }
}
export const GET=proxy; export const POST=proxy; export const PATCH=proxy; export const DELETE=proxy;
