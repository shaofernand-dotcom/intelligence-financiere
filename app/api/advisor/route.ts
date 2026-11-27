import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { generateFallbackAdvice } from "@/lib/advisorFallback";
import type { AdvisorRequest, AdvisorResponse } from "@/lib/advisorTypes";

export const runtime = "nodejs";

const SYSTEM_PROMPT = `Tu es un conseiller financier pour un particulier en Côte d'Ivoire (zone UEMOA, devise FCFA/XOF).
On te fournit un objet JSON déjà calculé par un moteur financier déterministe : tu ne dois JAMAIS recalculer
ni contredire ces chiffres, seulement les interpréter. Réponds TOUJOURS selon ce format structuré en 9 points,
en français, de façon concise et actionnable :
1. Constat chiffré
2. Opportunité/Risque
3. Stratégie
4. Montant concerné
5. Impact estimé
6. Niveau de risque
7. Étapes concrètes
8. Indicateurs à suivre
9. Données manquantes éventuelles`;

export async function POST(req: NextRequest) {
  let body: AdvisorRequest;
  try {
    body = (await req.json()) as AdvisorRequest;
  } catch {
    return NextResponse.json({ error: "Corps de requête JSON invalide." }, { status: 400 });
  }

  if (!body?.question || !body?.snapshot) {
    return NextResponse.json({ error: "Les champs 'question' et 'snapshot' sont requis." }, { status: 400 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    const advice = generateFallbackAdvice(body.snapshot, body.question);
    const response: AdvisorResponse = { advice, source: "fallback" };
    return NextResponse.json(response);
  }

  try {
    const client = new Anthropic({ apiKey });
    const message = await client.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 1200,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Données financières calculées (JSON) :\n${JSON.stringify(body.snapshot, null, 2)}\n\nQuestion de l'utilisateur : ${body.question}`,
        },
      ],
    });

    const textBlock = message.content.find((block) => block.type === "text");
    const advice = textBlock && "text" in textBlock ? textBlock.text : generateFallbackAdvice(body.snapshot, body.question);
    const response: AdvisorResponse = { advice, source: "anthropic" };
    return NextResponse.json(response);
  } catch (error) {
    // En cas d'échec de l'appel LLM, l'interface reste fonctionnelle grâce au moteur de repli.
    const advice = generateFallbackAdvice(body.snapshot, body.question);
    const response: AdvisorResponse = { advice, source: "fallback" };
    return NextResponse.json(response);
  }
}
