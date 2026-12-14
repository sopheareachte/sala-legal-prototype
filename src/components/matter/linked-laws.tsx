"use client";
// "Laws relied on" card for a case or contract overview: the matter's lawRefs, linking to the library.
import { Landmark } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLang, useT } from "@/lib/i18n";
import { citation, lawHref } from "@/lib/laws";
import { useDB } from "@/lib/store";

export function LinkedLaws({ parentType, parentId }: { parentType: "case" | "contract"; parentId: string }) {
  const t = useT();
  const { lang } = useLang();
  const { db, can } = useDB();
  if (!can("library.view")) return null;
  const matter = parentType === "case" ? db.cases.find((c) => c.id === parentId) : db.contracts.find((c) => c.id === parentId);
  const refs = (matter?.lawRefs ?? [])
    .map((r) => {
      const law = db.laws.find((l) => l.id === r.lawId);
      if (!law) return null;
      const article = r.articleId ? law.articles.find((a) => a.id === r.articleId) : undefined;
      return { r, law, article };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Laws relied on")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {refs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("No laws linked yet. Link articles from the law library or from the document editor.")}
          </p>
        ) : (
          <ul className="divide-y">
            {refs.map(({ r, law, article }) => (
              <li key={r.id} className="py-2 first:pt-0 last:pb-0">
                <a href={`#${lawHref(law.id, article?.id)}`} className="text-sm font-medium text-primary hover:underline">
                  {citation(law, article, lang === "km" ? "km" : "en")}
                </a>
                {r.note && <p className="text-xs text-muted-foreground">{r.note}</p>}
              </li>
            ))}
          </ul>
        )}
        <a href="#library" className="inline-flex w-fit items-center gap-1.5 text-sm text-primary hover:underline">
          <Landmark className="size-4" strokeWidth={1.5} aria-hidden />
          {t("Open the law library")}
        </a>
      </CardContent>
    </Card>
  );
}
