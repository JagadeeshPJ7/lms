import { handleApi } from "../../../lib/server/inavap-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ resource: string }> };
export async function GET(request: Request, { params }: Context) {
  return handleApi(request, (await params).resource);
}
export async function POST(request: Request, { params }: Context) {
  return handleApi(request, (await params).resource);
}
export async function PATCH(request: Request, { params }: Context) {
  return handleApi(request, (await params).resource);
}
