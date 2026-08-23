import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AnswerArticle } from "@/components/AnswerArticle";
import { getPublishedSlugs, isPublished } from "@/lib/answers";
import { getAnswer } from "@/lib/content";
import {
  getPublishedQuestionBySlug,
  getPublishedRelatedQuestions,
} from "@/lib/questions";
import { getAlternateSlug, isDutchSlug } from "@/lib/translations";
import { SITE } from "@/lib/site";

type Props = {
  params: Promise<{ slug: string }>;
};

/** Only published answers are built at deploy time. Others render on first visit. */
export function generateStaticParams() {
  return getPublishedSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!isPublished(slug)) return { title: "Not found" };

  const question = getPublishedQuestionBySlug(slug);
  if (!question) return { title: "Question not found" };

  const answer = getAnswer(slug);
  const description =
    answer?.directAnswer ?? `Duidelijk antwoord op: ${question.question}`;
  const alternate = getAlternateSlug(slug);
  const languages: Record<string, string> = {
    [isDutchSlug(slug) ? "nl" : "en"]: `/q/${question.slug}`,
  };
  if (alternate) {
    languages[alternate.locale] = `/q/${alternate.slug}`;
  }

  return {
    title: question.question,
    description,
    robots: { index: true, follow: true },
    openGraph: {
      title: question.question,
      description,
      type: "article",
      locale: isDutchSlug(slug) ? "nl_NL" : "en_US",
    },
    alternates: {
      canonical: `/q/${question.slug}`,
      languages,
    },
  };
}

export default async function QuestionPage({ params }: Props) {
  const { slug } = await params;
  if (!isPublished(slug)) notFound();

  const question = getPublishedQuestionBySlug(slug);
  if (!question) notFound();

  const answer = getAnswer(slug);
  if (!answer) notFound();

  const related = getPublishedRelatedQuestions(question, 8);
  const alternate = getAlternateSlug(slug);
  const dutch = isDutchSlug(slug);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: dutch ? "nl" : "en",
    mainEntity: [
      {
        "@type": "Question",
        name: question.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: answer.directAnswer,
        },
      },
      ...(answer.faqs ?? []).map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer,
        },
      })),
    ],
  };

  return (
    <div className="answer-page" lang={dutch ? "nl" : undefined}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {alternate ? (
        <p className="shell answer-lang-switch">
          {dutch ? (
            <>
              Engels: <a href={`/q/${alternate.slug}`}>English version</a>
            </>
          ) : (
            <>
              Nederlands:{" "}
              <a href={`/q/${alternate.slug}`}>Nederlandse versie</a>
            </>
          )}
          {" · "}
          <span className="answer-lang-site">{SITE.name}</span>
        </p>
      ) : null}
      <AnswerArticle question={question} answer={answer} related={related} />
    </div>
  );
}
