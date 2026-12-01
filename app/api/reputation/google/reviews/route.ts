import { NextResponse } from "next/server";
import type { ReviewInput } from "@/app/reputacao/engine";
import { getGoogleAccessToken } from "@/app/lib/reputation-google-session";

const starToNumber: Record<string, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const locationId = url.searchParams.get("locationId")?.replace(/^locations\//, "").trim();

  const accountId = url.searchParams.get("accountId")?.trim();
  if (!accountId || !/^\d+$/.test(accountId) || !locationId || !/^\d+$/.test(locationId)) {
    return NextResponse.json({ error: "accountId e locationId válidos são obrigatórios." }, { status: 400 });
  }

  try {
    const accessToken = await getGoogleAccessToken();
    const endpoint = new URL(
      `https://mybusiness.googleapis.com/v4/accounts/${encodeURIComponent(accountId)}/locations/${encodeURIComponent(locationId)}/reviews`
    );
    endpoint.searchParams.set("pageSize", "50");
    endpoint.searchParams.set("orderBy", "update_time desc");

    const response = await fetch(endpoint, {
      headers: { authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data?.error?.message || "Falha ao listar avaliações.");
    }

    const items = (data.reviews || []).map((item: any) => {
      const review: ReviewInput = {
        id: item.reviewId,
        reviewerName: item.reviewer?.displayName || "Cliente",
        rating: starToNumber[item.starRating] || 0,
        comment: item.comment || "",
      };

      return {
        review,
        decision: { risk: 'nao_avaliado', action: 'somente leitura', response: '' },
      };
    });

    return NextResponse.json({
      connected: true,
      mode: "pilot",
      autopublish: false,
      locationId,
      averageRating: data.averageRating,
      totalReviewCount: data.totalReviewCount,
      reviews: items,
    }, {headers:{"Cache-Control":"private, no-store"}});
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Falha ao consultar avaliações." },
      { status: 502 }
    );
  }
}
