interface InfoPageProps {
  page: 'about' | 'contact' | 'privacy' | 'terms' | 'guidelines';
  brandName: string;
}

export function InfoPage({ page, brandName }: InfoPageProps) {
  const content: Record<
    InfoPageProps['page'],
    { title: string; subtitle: string; sections: { heading: string; body: string }[] }
  > = {
    about: {
      title: `About ${brandName}`,
      subtitle: 'An independent, community-first ledger for video game discovery and critique.',
      sections: [
        {
          heading: '100% Player-Generated Scores',
          body: `${brandName} never fabricates user reviews or editorializes community ratings. Every overall score, sub-score, and distribution chart is computed directly from real visitor and registered member submissions stored in PostgreSQL.`,
        },
        {
          heading: 'Every Platform in One Place',
          body: 'Whether you play on PC, PlayStation, Xbox, Nintendo, Android, iOS, or directly in your browser, you can compare titles side by side and discover games suited to your preferences.',
        },
      ],
    },
    contact: {
      title: 'Contact & Partnerships',
      subtitle: 'Editorial inquiries, metadata corrections, and sponsorship disclosures.',
      sections: [
        {
          heading: 'General & Moderation Support',
          body: 'To request catalogue metadata updates, report security vulnerabilities, or inquire about moderation decisions, reach our operations team at editorial@gameledger.example.',
        },
        {
          heading: 'Advertising & Affiliate Inquiries',
          body: 'All sponsored listings and affiliate hardware links are clearly labelled and strictly isolated from community score calculation.',
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      subtitle: 'How we handle guest sessions, accounts, and rating integrity.',
      sections: [
        {
          heading: 'Guest Rating Identifiers',
          body: 'To prevent duplicate guest ratings while preserving privacy, anonymous guest sessions use an HTTP-only signed cookie hashed server-side with HMAC-SHA256. Raw session tokens are never stored in the database.',
        },
        {
          heading: 'Registered Accounts',
          body: 'Account sign-in is secured through Firebase Authentication. You control whether your reviewer profile and activity feed are visible publicly or kept private.',
        },
      ],
    },
    terms: {
      title: 'Terms of Service',
      subtitle: 'Rules governing contributions, moderation, and commercial disclosures.',
      sections: [
        {
          heading: 'Authentic Contributions',
          body: 'Automated rating manipulation, spam, brigading, and abusive language are prohibited. Our moderation team logs all enforcement actions in an internal audit trail.',
        },
        {
          heading: 'Monetization Transparency',
          body: 'Purchases made through affiliate store links may earn a commission at no cost to you. Guest ratings carry an unverified ownership disclosure.',
        },
      ],
    },
    guidelines: {
      title: 'Community Guidelines',
      subtitle: 'Keeping reviews constructive, helpful, and spoiler-respectful.',
      sections: [
        {
          heading: 'Focus on Gameplay & Craft',
          body: 'Share what worked and what fell short across gameplay mechanics, visuals, story, replayability, and multiplayer stability. Use the Pros and Cons sections to summarize key takeaways.',
        },
        {
          heading: 'Respectful Critique',
          body: 'Critique games honestly without harassing developers or fellow reviewers. Use the Report button on any review that violates these standards.',
        },
      ],
    },
  };

  const doc = content[page];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2 border-b border-white/[0.08] pb-6">
        <h1 className="font-display text-3xl font-bold text-white">{doc.title}</h1>
        <p className="text-base text-slate-400">{doc.subtitle}</p>
      </div>

      <div className="space-y-6">
        {doc.sections.map((s) => (
          <section
            key={s.heading}
            className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-2"
          >
            <h2 className="font-display text-lg font-semibold text-white">{s.heading}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{s.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
