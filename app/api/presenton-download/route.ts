import { NextResponse } from "next/server";

const DEFAULT_PRESENTON_URL = "http://localhost:5000";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawPath = searchParams.get("path")?.trim();
  const title = searchParams.get("title")?.trim() || "studyforge-slides";

  if (!rawPath) {
    return NextResponse.json(
      { error: "Missing Presenton file path." },
      { status: 400 }
    );
  }

  const presentonUrl = (
    process.env.PRESENTON_URL?.trim() || DEFAULT_PRESENTON_URL
  ).replace(/\/+$/, "");
  const presentonApiKey = process.env.PRESENTON_API_KEY?.trim();

  let targetUrl: string;
  if (/^https?:\/\//i.test(rawPath)) {
    const parsedTarget = new URL(rawPath);
    const parsedBase = new URL(presentonUrl);
    if (parsedTarget.origin !== parsedBase.origin) {
      return NextResponse.json(
        { error: "Invalid Presenton download origin." },
        { status: 400 }
      );
    }
    targetUrl = parsedTarget.toString();
  } else {
    const normalizedPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
    targetUrl = `${presentonUrl}${normalizedPath}`;
  }

  try {
    const upstream = await fetch(targetUrl, {
      headers: presentonApiKey
        ? { Authorization: `Bearer ${presentonApiKey}` }
        : undefined,
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Presenton download failed with status ${upstream.status}.` },
        { status: upstream.status }
      );
    }

    const safeName =
      title
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
        .replace(/\s+/g, "-")
        .slice(0, 80) || "studyforge-slides";

    const bytes = await upstream.arrayBuffer();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": `attachment; filename="${safeName}.pptx"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not download .pptx from Presenton.",
      },
      { status: 503 }
    );
  }
}
