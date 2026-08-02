import { processOperation, type Values } from "../../lib/processOperation";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      operation?: string;
      values?: Values;
    };
    if (!body.operation)
      return Response.json(
        { ok: false, error: "Missing operation." },
        { status: 400 },
      );
    const result = await processOperation(body.operation, body.values ?? {});
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Processing failed.";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}