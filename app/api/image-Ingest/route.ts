import { NextResponse } from "next/server";
import { openai } from '@/lib/canvas/ai';
import { kbColumns } from '@/lib/canvas/kb';
import { isKbId } from '@/lib/canvas/profile';
import { enterProfile } from '@/lib/canvas/lessonContext';
import { profileForLesson } from '@/lib/canvas/lessonProfiles';
import { isLessonId } from '@/lib/canvas/store';
import { lazySupabaseAdmin } from "@/lib/supabase/admin";
import { requireIngestAdmin } from "@/lib/requireAdmin";
import { EXTENSION, sniffPicture, suitablePicture } from "@/lib/imageCheck";

const supabase = lazySupabaseAdmin();   // created on first use, so the build doesn't need env vars

// The themes a picture is related to in its description: the blue catfish lesson's, as they always were; any other
// lesson's in general terms (was: every lesson's pictures were related to "the fish itself… cooking and eating it")
const BLUE_CATFISH_THEMES = "the fish itself, its size or biology, the native species it preys on, its ecosystem impact, commercial harvesting, cooking and eating it, or human response";
const GENERAL_THEMES = "the people, places, things, events or ideas the lesson teaches about";

async function describeImage(imageUrl: string, themes = BLUE_CATFISH_THEMES): Promise<string> {
  const res = await openai('chat/completions', {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-6-luna",
      reasoning_effort: "low",
      messages: [
        {
          role: "system",
          content: `Describe this image for a lesson about {{about}}. State factually what is visible — subject, setting, notable details, scale, activity. Then, in the same description, state plainly how this image most likely relates to the lesson's themes: ${themes}. Use the vocabulary someone would search for when looking for an image about that theme. 3-4 sentences. Describe only what you can see; when stating the likely relevance, keep it to the obvious connection, not speculation about specifics you cannot verify.`,
        },
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: imageUrl } },
          ],
        },
      ],
      max_completion_tokens: 1250,
    }),
  });

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() ?? '';
}

async function embed(text: string): Promise<number[]> {
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({ model: "text-embedding-3-small", input: text }),
  });
  const data = await res.json();
  return data.data[0].embedding;
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    // Corpus write path — restricted to ingest admins.
    const gate = await requireIngestAdmin(req);
    if (gate) return gate;

    const formData = await req.formData().catch(() => null);
    if (!formData) return NextResponse.json({ error: "Send the picture as a form, in \"file\"" }, { status: 400 });
    const file = formData.get("file") as File;
    const rawDescription = formData.get("description");
    const manualDescription = typeof rawDescription === "string" ? rawDescription.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 2000) || null : null;
    // The knowledge base it goes in ('shared': every lesson; none: the blue catfish lesson's)
    // (the lesson it's uploaded in, from the editor: the AI's description is written for that lesson, not the blue catfish one)
    const lessonId = String(formData.get("lesson") ?? "").trim();
    if (isLessonId(lessonId)) enterProfile(await profileForLesson(lessonId));
    const kbRaw = String(formData.get("kb") ?? "").trim();
    const kb = isKbId(kbRaw) ? kbRaw : "blue-catfish";

    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }
    // Pictures only, and not huge: the type was taken from the browser as is,
    // so a web page or script could be stored (and served) as a "picture"
    if (!IMAGE_TYPES.includes(file.type)) {
      return NextResponse.json({ error: "Upload a JPG, PNG, WebP or GIF picture." }, { status: 415 });
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "That picture is over 10 MB. Please make it smaller." }, { status: 413 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    // What the file really is, from its bytes (the type above is only what the browser says)
    const type = sniffPicture(buffer);
    if (!type) {
      return NextResponse.json({ error: "That file isn’t really a JPG, PNG, WebP or GIF picture." }, { status: 415 });
    }
    const tagged = await kbColumns();
    if (!tagged && kb !== "blue-catfish") throw new Error("Run supabase/migrations/024_knowledge_bases.sql first: until then every picture is the blue catfish lesson's.");

    // Right for a children's lesson? (the AI looks at it before it's stored anywhere)
    const check = await suitablePicture(buffer, type);
    if (!check.ok) {
      return NextResponse.json({ error: `That picture can’t be used in a lesson${check.why ? `: ${check.why}` : ""}.` }, { status: 422 });
    }

    // 1. Upload image to Supabase Storage (the name keeps only safe characters, and ends in its real type)
    // was: const fileName = `${Date.now()}_${file.name}`;
    const base = file.name.replace(/\.[^.]*$/, "").replace(/[^\w-]+/g, "_").slice(-60) || "picture";
    const fileName = `${Date.now()}_${base}.${EXTENSION[type]}`;

    const { error: uploadError } = await supabase.storage
      .from("slide-imagesv2")
      .upload(fileName, buffer, {
        contentType: type,
        upsert: false,
      });

    if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

    // 2. Get public URL
    const { data: urlData } = supabase.storage
      .from("slide-imagesv2")
      .getPublicUrl(fileName);

    const url = urlData.publicUrl;

    
    // 3. Get and Embed the description
    const description = manualDescription ?? await describeImage(url, kb === "blue-catfish" || /^blue-catfish/.test(lessonId) || !lessonId ? BLUE_CATFISH_THEMES : GENERAL_THEMES);
    if (!description) throw new Error("Could not generate a description for this image");
    
    const embedding = await embed(description);

    // 4. Insert into images table
    const { error: insertError } = await supabase
      .from("images2")
      .insert({ url, description, embedding, ...(tagged ? { kb } : {}) });

    if (insertError) throw new Error(`Insert failed: ${insertError.message}`);

    return NextResponse.json({ success: true, url, description });
  } catch (err: any) {
    console.error("Image ingestion error:", err);
    // (editors only; still, no internal error text beyond a short reason)
    return NextResponse.json(
      { error: `The picture couldn’t be added${err?.message ? `: ${String(err.message).slice(0, 160)}` : ""}` },
      { status: 500 }
    );
  }
}
