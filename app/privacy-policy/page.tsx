import type { Metadata } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { withDefaultSocial } from "@/lib/seo/metadata";

import { createBreadcrumbSchema } from "@/lib/seo/schema";

export const metadata: Metadata = withDefaultSocial(
  {
    title: "Privacy Policy",
    description:
      "Learn how AlloyPress collects, uses, shares, and protects personal information, including cookies, analytics, session replay, affiliate links, advertising, and your rights under India's DPDP Act, GDPR, and US state privacy laws.",
    alternates: { canonical: "/privacy-policy" },
  },
  "/privacy-policy"
);

type Block =
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "h4"; text: string }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "contact" };

type PrivacySection = {
  number: string;
  title: string;
  blocks: Block[];
};

const LAST_UPDATED = "December 6, 2026";
const LAST_UPDATED_SHORT = "DEC 6 · 2026";

const privacySections: PrivacySection[] = [
  {
    number: "01",
    title: "Who Is Responsible for Your Information",
    blocks: [
      {
        type: "p",
        text: 'AlloyPress, operated from Tamil Nadu, India, is responsible for your information (called the "Data Fiduciary" under India\'s Digital Personal Data Protection Act, 2023, and the "controller" under the GDPR). You can reach us at [contact@alloypress.com](mailto:contact@alloypress.com).',
      },
    ],
  },
  {
    number: "02",
    title: "Information We Collect",
    blocks: [
      { type: "h4", text: "Information you give us" },
      {
        type: "ul",
        items: [
          "Your email address (and name, if you give it) when you subscribe to our newsletter.",
          "Your name, email address and message when you contact us or ask about our services.",
          "Feedback you submit through the tools page. We do not ask for personal information in feedback and do not need it, so please do not include any.",
        ],
      },
      { type: "h4", text: "Information collected automatically" },
      {
        type: "ul",
        items: [
          "IP address, approximate location derived from the IP address, browser type, device and operating system, internet service provider, and language.",
          "Pages viewed, referring pages, click data, scrolling, mouse movements, time on page and timestamps.",
          "Cookie and similar identifiers placed by our analytics, affiliate and advertising partners (see Cookies below).",
        ],
      },
      {
        type: "p",
        text: "We do not require you to create an account or log in, and we do not ask for payment details on the Site.",
      },
      { type: "h4", text: "Information from partners" },
      {
        type: "p",
        text: "Affiliate networks may tell us that a click or purchase came from our Site. This is usually reported without identifying you personally.",
      },
    ],
  },
  {
    number: "03",
    title: "How We Use Information",
    blocks: [
      {
        type: "ul",
        items: [
          "To run, secure and improve the Site and our tools.",
          "To understand how visitors use the Site, including through analytics, heatmaps and session replay.",
          "To send the newsletter you asked for and to reply to your messages and requests.",
          "To earn affiliate commissions, show advertising and measure how affiliate links and ads perform.",
          "To detect fraud, abuse and security problems.",
          "To meet legal obligations and enforce our [Terms & Conditions](/terms-and-conditions).",
        ],
      },
    ],
  },
  {
    number: "04",
    title: "Our Legal Bases (EEA, UK and Switzerland)",
    blocks: [
      {
        type: "p",
        text: "If you visit from the EEA, UK or Switzerland, we rely on the following legal bases:",
      },
      {
        type: "ul",
        items: [
          "**Legitimate interests:** for running and securing the Site, understanding how it is used, and funding it through affiliate links and advertising, where your interests do not override ours.",
          "**Consent:** where we ask for it, such as when you subscribe to the newsletter. You can withdraw consent at any time.",
          "**Contract:** where we need your details to deliver something you asked for.",
          "**Legal obligation:** where the law requires us to keep or disclose information.",
        ],
      },
    ],
  },
  {
    number: "05",
    title: "Cookies & Similar Technologies",
    blocks: [
      {
        type: "p",
        text: "We use cookies, web beacons, pixels and similar technologies. Some are needed for the Site to work. Others measure usage, show and measure advertising, or track affiliate referrals. You can control cookies in these ways:",
      },
      {
        type: "ul",
        items: [
          "Block or delete cookies in your browser settings. Blocking some cookies may affect how parts of the Site work.",
          "Send a Global Privacy Control (GPC) signal from your browser. Where our tools support it, we treat it as a request to opt out of sale and sharing.",
          "Use the opt-out choices on our [Do Not Sell or Share My Personal Information](/do-not-sell-my-info) page, including the advertising opt-out tools listed there.",
        ],
      },
      {
        type: "table",
        headers: ["Provider", "Purpose", "Cookies (examples)"],
        rows: [
          ["Google Analytics", "Measures traffic and usage", "_ga, _ga_ followed by an ID"],
          [
            "Microsoft Clarity",
            "Behavioral metrics, heatmaps and session replay",
            "_clck, _clsk, CLID (see Microsoft's Clarity cookie documentation for current names and durations)",
          ],
          [
            "Affiliate platforms, such as Impact and PartnerStack",
            "Track referrals and commissions",
            "Set by each platform when you click an affiliate link",
          ],
          [
            "Advertising networks",
            "Show and measure display ads",
            "Set by the ad networks that serve ads on the Site",
          ],
        ],
      },
      { type: "h4", text: "Microsoft Clarity" },
      {
        type: "p",
        text: "We partner with Microsoft Clarity and Microsoft Advertising to capture how you use and interact with our Site through behavioral metrics, heatmaps and session replay, to improve and market our products and services. Site usage data is captured using first-party and third-party cookies and other tracking technologies to determine the popularity of content and online activity. We also use this information for site optimization, fraud and security purposes, and advertising. Clarity masks the content of form fields by default, and we configure it to mask other sensitive areas of the Site. For visitors from the EEA, UK and Switzerland, Microsoft does not set Clarity cookies unless a valid consent signal is passed to it. Microsoft acts as an independent controller for Clarity data. Learn more in the [Microsoft Privacy Statement](https://www.microsoft.com/privacy/privacystatement).",
      },
      {
        type: "p",
        text: "Clarity keeps session recordings for 30 days, and heatmap and click data for up to 9 months. Clarity cannot delete the data of one individual. If you ask us to delete your data, we will stop collecting it where possible and the stored data will expire on these schedules.",
      },
      { type: "h4", text: "Google Analytics" },
      {
        type: "p",
        text: "We use Google Analytics to understand traffic and usage. Google processes this data under its own Privacy Policy, and keeps it for the retention period set in our Google Analytics account. You can opt out with the [Google Analytics opt-out browser add-on](https://tools.google.com/dlpage/gaoptout).",
      },
    ],
  },
  {
    number: "06",
    title: "Affiliate Links & Advertising",
    blocks: [
      {
        type: "p",
        text: "Some pages contain affiliate links through platforms such as Impact, PartnerStack and other affiliate programs. If you click one and buy something, we may earn a commission at no extra cost to you.",
      },
      {
        type: "p",
        text: "The Site also shows display advertising served by third-party ad networks. These partners may set their own cookies, web beacons and pixels, may use them to show ads based on your browsing, and handle that information under their own privacy policies. We do not control those practices. See our [Terms & Conditions](/terms-and-conditions) for how affiliate and paid relationships relate to our editorial content.",
      },
    ],
  },
  {
    number: "07",
    title: "Newsletter",
    blocks: [
      {
        type: "p",
        text: "If you subscribe, we use your email address to send you updates. We manage the newsletter ourselves and do not use an outside newsletter service. You can unsubscribe at any time by replying to any email or writing to [contact@alloypress.com](mailto:contact@alloypress.com). We keep your email until you unsubscribe, and then only as long as needed to honor your opt-out.",
      },
    ],
  },
  {
    number: "08",
    title: "Feedback on the Tools Page",
    blocks: [
      {
        type: "p",
        text: "Feedback you submit is sent to us by email at [contact@alloypress.com](mailto:contact@alloypress.com) and used to improve our tools and content. We keep it for as long as it is useful for reference. Please do not include names, contact details or other personal information. If you ask us to delete your feedback, we will.",
      },
    ],
  },
  {
    number: "09",
    title: "Who We Share Information With",
    blocks: [
      {
        type: "p",
        text: "We do not sell your personal information for money. We share information with:",
      },
      {
        type: "ul",
        items: [
          "Service providers that host the Site and provide analytics and session replay (including Google and Microsoft).",
          "Affiliate platforms and advertising networks, as described above.",
          "Authorities or advisers, where the law requires it or to protect our rights.",
          "A buyer or successor, if the business is sold or reorganized.",
        ],
      },
      {
        type: "p",
        text: 'Some advertising, analytics and affiliate technologies may count as "selling" or "sharing" personal information under certain US state laws. You can opt out on our [Do Not Sell or Share My Personal Information](/do-not-sell-my-info) page.',
      },
    ],
  },
  {
    number: "10",
    title: "International Transfers",
    blocks: [
      {
        type: "p",
        text: "We are based in India, and our service providers (including Google and Microsoft) process data in other countries, including the United States and the EU. By using the Site you understand your information may be transferred to and stored in countries whose data protection laws differ from yours. Where required, our providers rely on safeguards such as standard contractual clauses or equivalent frameworks.",
      },
    ],
  },
  {
    number: "11",
    title: "How Long We Keep Information",
    blocks: [
      {
        type: "ul",
        items: [
          "**Session recordings (Clarity):** 30 days. Heatmap and click data: up to 9 months.",
          "**Google Analytics data:** for the retention period set in our Google Analytics account.",
          "**Newsletter email addresses:** until you unsubscribe.",
          "**Messages, inquiries and feedback:** for as long as they are useful for reference, or until you ask us to delete them.",
          "**Technical logs:** our hosting provider may keep standard server logs under its own policies. We do not run our own tracking of personal data beyond the tools described here.",
        ],
      },
      {
        type: "p",
        text: "We may keep information longer where needed for legal obligations, dispute resolution or enforcement.",
      },
    ],
  },
  {
    number: "12",
    title: "Your Rights",
    blocks: [
      { type: "h4", text: "All visitors" },
      {
        type: "p",
        text: "You can ask us to tell you what personal information we hold about you, correct it, or delete it, and you can unsubscribe from emails at any time.",
      },
      { type: "h4", text: "India (Digital Personal Data Protection Act, 2023)" },
      {
        type: "p",
        text: "You can request access to a summary of your personal data, correction, completion, updating and erasure, withdraw consent, nominate another person to exercise your rights if you die or become incapacitated, and use our grievance process below.",
      },
      { type: "h4", text: "EEA, UK and Switzerland (GDPR)" },
      {
        type: "p",
        text: "You have the right to access, correct, delete, restrict or object to processing of your data, to data portability, and to withdraw consent at any time. You may also complain to your local data protection authority.",
      },
      { type: "h4", text: "California and other US states" },
      {
        type: "p",
        text: "Depending on where you live, you may have the right to know what personal information we collect, use and share, to delete or correct it, to opt out of its sale or sharing, and to not be treated differently for using these rights.",
      },
      {
        type: "p",
        text: "Categories we collect: identifiers (such as IP address and email), internet activity (pages viewed, clicks), device information, approximate location, and the content of messages and feedback. We collect these from you and from your device, for the purposes listed above, and disclose them to the providers listed above. We do not knowingly sell or share personal information of people under 18.",
      },
      {
        type: "p",
        text: "To exercise your rights, email [contact@alloypress.com](mailto:contact@alloypress.com) or use the [Do Not Sell or Share](/do-not-sell-my-info) page. We may need to verify your identity, and you may use an authorized agent. We aim to reply within 45 days.",
      },
    ],
  },
  {
    number: "13",
    title: "Grievance Officer",
    blocks: [
      {
        type: "p",
        text: "For questions or complaints about how we handle your personal information, contact our Grievance Officer:",
      },
      {
        type: "ul",
        items: [
          "**Name:** Zainab, Co-founder, AlloyPress",
          "**Email:** [contact@alloypress.com](mailto:contact@alloypress.com)",
        ],
      },
      {
        type: "p",
        text: "We will respond as soon as reasonably possible.",
      },
    ],
  },
  {
    number: "14",
    title: "Children's Privacy",
    blocks: [
      {
        type: "p",
        text: "The Site is not directed to anyone under 18. We do not knowingly collect personal information from children. If you believe a child has given us personal information, contact us and we will delete it.",
      },
    ],
  },
  {
    number: "15",
    title: "Security",
    blocks: [
      {
        type: "p",
        text: "We use reasonable measures to protect personal information. No method of transmission or storage is completely secure. If a breach affects your data, we will notify you and the authorities as the law requires.",
      },
    ],
  },
  {
    number: "16",
    title: "Links to Other Sites",
    blocks: [
      {
        type: "p",
        text: "The Site links to other websites. We are not responsible for their content or privacy practices, and we encourage you to read their policies.",
      },
    ],
  },
  {
    number: "17",
    title: "Changes to This Policy",
    blocks: [
      {
        type: "p",
        text: 'We may update this policy. We will post the new version here with a new "Last updated" date. For material changes, we will give a clearer notice, such as a message on the Site or an email to subscribers.',
      },
    ],
  },
  {
    number: "18",
    title: "Contact Us",
    blocks: [
      {
        type: "p",
        text: "AlloyPress, Tamil Nadu, India",
      },
      { type: "contact" },
    ],
  },
];

const breadcrumbSchema = {
  "@context": "https://schema.org",
  "@graph": [
    createBreadcrumbSchema([
      { name: "Home", url: "/" },
      { name: "Privacy Policy", url: "/privacy-policy" },
    ]),
  ],
};

/**
 * Tiny inline renderer: supports [label](href) links and **bold**.
 */
function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g);

  return parts.map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const [, label, href] = link;
      const external = /^https?:\/\//.test(href);
      return (
        <a
          key={index}
          href={href}
          {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
        >
          {label}
        </a>
      );
    }

    const bold = part.match(/^\*\*([^*]+)\*\*$/);
    if (bold) {
      return <strong key={index}>{bold[1]}</strong>;
    }

    return part;
  });
}

function renderBlock(block: Block, index: number) {
  switch (block.type) {
    case "p":
      return <p key={index}>{renderInline(block.text)}</p>;

    case "h4":
      return <h4 key={index}>{block.text}</h4>;

    case "ul":
      return (
        <ul key={index}>
          {block.items.map((item) => (
            <li key={item}>
              <span>•</span>
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );

    case "table":
      return (
        <div className="privacy-table-wrap" key={index}>
          <table>
            <thead>
              <tr>
                {block.headers.map((header) => (
                  <th key={header}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell) => (
                    <td key={cell}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "contact":
      return (
        <div className="contact-block" key={index}>
          <a href="mailto:contact@alloypress.com">contact@alloypress.com ↗</a>
          <a href="https://alloypress.com" target="_blank" rel="noreferrer">
            https://alloypress.com ↗
          </a>
        </div>
      );

    default:
      return null;
  }
}

export default function PrivacyPolicyPage() {
  return (
    <>
      <Script
        id="privacy-policy-breadcrumb-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbSchema),
        }}
      />
      <main className="privacy-page">
        <style dangerouslySetInnerHTML={{ __html: styles }} />

        <section className="privacy-hero">
          <div className="privacy-hero-grid" aria-hidden="true" />
          <div className="privacy-hero-glow" aria-hidden="true" />

          <div className="privacy-container privacy-hero-inner">
            <div className="privacy-kicker">
              <span />
              LEGAL · ALLOYPRESS
            </div>

            <h1>
              Our Privacy
              <br />
              <em>Policy.</em>
            </h1>

            <p>
              A clear explanation of what information we collect, why we use it,
              and the choices available to you.
            </p>

            <div className="privacy-hero-meta">
              <span>DOCUMENT · PRIVACY-01</span>
              <span>LAST UPDATED · {LAST_UPDATED.toUpperCase()}</span>
            </div>
          </div>
        </section>

        <section className="privacy-content">
          <div className="privacy-container">
            <div className="privacy-layout">
              <aside
                className="privacy-sidebar"
                aria-label="Privacy navigation"
              >
                <div className="sidebar-label">LEGAL DOCUMENTS</div>

                <a className="active" href="#privacy">
                  <span>01</span>
                  Privacy Policy
                </a>

                <a href="/terms-and-conditions">
                  <span>02</span>
                  Terms &amp; Conditions
                </a>

                <a href="/do-not-sell-my-info">
                  <span>03</span>
                  Do Not Sell My Info
                </a>

                <div className="sidebar-note">
                  <span className="note-dot" />
                  Have questions?
                  <a href="mailto:contact@alloypress.com">
                    Contact AlloyPress ↗
                  </a>
                </div>
              </aside>

              <article id="privacy" className="privacy-document">
                <header className="document-intro">
                  <div>
                    <span className="document-label">PRIVACY POLICY</span>
                    <h2>
                      Your privacy matters. Here is how AlloyPress handles
                      information.
                    </h2>
                  </div>
                  <span className="document-date">{LAST_UPDATED_SHORT}</span>
                </header>

                <div className="document-notice">
                  <strong>Last Updated: {LAST_UPDATED}</strong>
                  <p>
                    This Privacy Policy explains how AlloyPress (&ldquo;AlloyPress&rdquo;,
                    &ldquo;we&rdquo;, &ldquo;us&rdquo;), a website and brand operated from India and
                    supported by NV Digital, a GST-registered business,
                    collects, uses, shares and protects personal information
                    when you visit alloypress.com (the &ldquo;Site&rdquo;), contact us,
                    subscribe to our newsletter, use our tools or send us
                    feedback. We are based in Tamil Nadu, India, and the Site is
                    available worldwide. By using the Site you acknowledge this
                    policy.
                  </p>
                </div>

                <div className="document-body">
                  {privacySections.map((section) => (
                    <section className="privacy-section" key={section.number}>
                      <div className="privacy-index">{section.number}</div>

                      <div className="privacy-copy">
                        <h3>{section.title}</h3>
                        {section.blocks.map((block, index) =>
                          renderBlock(block, index)
                        )}
                      </div>
                    </section>
                  ))}
                </div>

                <footer className="document-footer">
                  <span>END OF DOCUMENT</span>
                  <span>ALLOYPRESS · PRIVACY-01</span>
                </footer>
              </article>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}

const styles = `
.privacy-page{
  background:var(--background);
  color:var(--text-primary);
  overflow:hidden;
}

.privacy-page *{box-sizing:border-box}

.privacy-container{
  width:min(1160px,calc(100% - 48px));
  margin:0 auto;
}

.privacy-hero{
  position:relative;
  overflow:hidden;
  min-height:410px;
  display:flex;
  align-items:center;
  background:var(--surface);
  color:var(--text-primary);
  isolation:isolate;
}

.privacy-hero {
  background: var(--background);
  color: var(--text-primary);
}

.privacy-hero-glow{
  position:absolute;
  width:640px;
  height:380px;
  right:-190px;
  top:-135px;
  background:radial-gradient(circle,var(--brand-soft),transparent 68%);
  filter:blur(10px);
}

.privacy-hero-inner{
  position:relative;
  z-index:2;
  padding:82px 0 76px;
}

.privacy-kicker{
  display:flex;
  align-items:center;
  gap:9px;
  color:var(--brand);
  font:700 var(--text-xs)/1.2 var(--font-mono);
  letter-spacing:.12em;
}

.privacy-kicker span{
  width:6px;
  height:6px;
  flex:0 0 6px;
  border-radius:50%;
  background:var(--brand);
  box-shadow:0 0 0 5px var(--brand-soft);
}

.privacy-hero h1{
  max-width:800px;
  margin:18px 0 16px;
  color:var(--text-primary);
  font:700 clamp(48px,7vw,78px)/.99 var(--font-ui);
  letter-spacing:-.065em;
}

.privacy-hero h1 em{
  color:var(--brand);
  font-style:normal;
}

.privacy-hero p{
  max-width:690px;
  margin:0;
  color:var(--text-secondary);
  font:400 var(--text-lg)/1.75 var(--font-body);
}

.privacy-hero-meta{
  display:flex;
  flex-wrap:wrap;
  gap:24px;
  margin-top:28px;
  color:var(--text-muted);
  font:600 var(--text-xs)/1.3 var(--font-mono);
  letter-spacing:.08em;
}

.privacy-content{
  padding:72px 0 100px;
  background:
    radial-gradient(circle at 90% 5%,var(--brand-soft),transparent 26%),
    var(--background-base);
}

.privacy-layout{
  display:grid;
  grid-template-columns:210px minmax(0,1fr);
  gap:36px;
  align-items:start;
}

.privacy-sidebar{
  position:sticky;
  top:96px;
  padding:20px 18px;
  border:1px solid var(--border);
  border-radius:var(--radius-md);
  background:rgba(255,255,255,.78);
  backdrop-filter:blur(12px);
}

.sidebar-label{
  margin-bottom:14px;
  color:var(--text-muted);
  font:700 var(--text-xs)/1.3 var(--font-mono);
  letter-spacing:.08em;
}

.privacy-sidebar>a{
  display:grid;
  grid-template-columns:30px 1fr;
  gap:8px;
  align-items:center;
  padding:9px 0;
  color:var(--text-secondary);
  text-decoration:none;
  font:600 var(--text-xs)/1.45 var(--font-ui);
  transition:color .2s ease;
}

.privacy-sidebar>a span{
  color:var(--text-muted);
  font:700 11px/1 var(--font-mono);
}

.privacy-sidebar>a:hover,
.privacy-sidebar>a.active{
  color:var(--brand);
}

.privacy-sidebar>a.active span{
  color:var(--brand);
}

.sidebar-note{
  margin-top:20px;
  padding-top:18px;
  border-top:1px solid var(--border);
  color:var(--text-muted);
  font:600 var(--text-xs)/1.55 var(--font-mono);
}

.note-dot{
  display:inline-block;
  width:6px;
  height:6px;
  margin-right:7px;
  border-radius:50%;
  background:var(--brand);
}

.sidebar-note a{
  display:block;
  margin-top:7px;
  color:var(--brand);
  text-decoration:none;
  font-weight:700;
}

.privacy-document{
  overflow:hidden;
  border:1px solid var(--border);
  border-radius:var(--radius-lg);
  background:var(--card);
  box-shadow:0 18px 55px var(--border-soft);
}

.document-intro{
  display:flex;
  align-items:flex-end;
  justify-content:space-between;
  gap:30px;
  padding:34px 38px 31px;
  border-bottom:1px solid var(--border);
  background:
    linear-gradient(135deg,var(--brand-subtle),transparent 40%),
    #fff;
}

.document-label{
  color:var(--brand);
  font:700 var(--text-xs)/1.3 var(--font-mono);
  letter-spacing:.1em;
}

.document-intro h2{
  max-width:720px;
  margin:10px 0 0;
  color:var(--text-primary);
  font:700 clamp(24px,3vw,32px)/1.2 var(--font-ui);
  letter-spacing:-.035em;
}

.document-date{
  flex:0 0 auto;
  color:var(--text-muted);
  font:600 var(--text-xs)/1.3 var(--font-mono);
}

.document-notice{
  padding:20px 38px;
  border-bottom:1px solid var(--border);
  background:var(--brand-subtle);
}

.document-notice strong{
  display:block;
  margin-bottom:7px;
  color:var(--text-primary);
  font:700 var(--text-sm)/1.5 var(--font-ui);
}

.document-notice p{
  max-width:820px;
  margin:0;
  color:var(--text-secondary);
  font:400 var(--text-md)/1.75 var(--font-body);
}

.privacy-section{
  display:grid;
  grid-template-columns:58px minmax(0,1fr);
  gap:20px;
  padding:34px 38px;
  border-bottom:1px solid var(--border);
}

.privacy-section:last-child{
  border-bottom:0;
}

.privacy-index{
  padding-top:4px;
  color:var(--brand);
  font:700 var(--text-xs)/1.2 var(--font-mono);
}

.privacy-copy h3{
  margin:0 0 13px;
  color:var(--text-primary);
  font:700 20px/1.35 var(--font-ui);
  letter-spacing:-.025em;
}

.privacy-copy h4{
  margin:22px 0 8px;
  color:var(--text-primary);
  font:700 17px/1.4 var(--font-ui);
  letter-spacing:-.01em;
}

.privacy-copy h3 + h4{
  margin-top:4px;
}

.privacy-copy p{
  max-width:820px;
  margin:0 0 12px;
  color:var(--text-secondary);
  font:400 var(--text-md)/1.82 var(--font-body);
}

.privacy-copy ul{
  display:grid;
  gap:9px;
  max-width:820px;
  margin:12px 0 16px;
  padding:0;
  list-style:none;
}

.privacy-copy li{
  position:relative;
  padding-left:24px;
  color:var(--text-secondary);
  font:400 var(--text-md)/1.75 var(--font-body);
}

.privacy-copy li>span{
  position:absolute;
  left:0;
  top:0;
  color:var(--brand);
  font:700 18px/1.5 var(--font-mono);
}

.privacy-copy strong{
  color:var(--text-primary);
  font-weight:700;
}

.privacy-copy p a,
.privacy-copy li a{
  color:var(--brand);
  text-decoration:underline;
  text-underline-offset:3px;
}

.privacy-copy p a:hover,
.privacy-copy li a:hover{
  text-decoration:none;
}

.privacy-copy>*:last-child{
  margin-bottom:0;
}

.privacy-table-wrap{
  max-width:820px;
  margin:16px 0 18px;
  overflow-x:auto;
  border:1px solid var(--border);
  border-radius:var(--radius-sm);
}

.privacy-table-wrap table{
  width:100%;
  min-width:560px;
  border-collapse:collapse;
}

.privacy-table-wrap th,
.privacy-table-wrap td{
  padding:12px 14px;
  border-bottom:1px solid var(--border);
  text-align:left;
  vertical-align:top;
  font:400 15px/1.65 var(--font-body);
  color:var(--text-secondary);
}

.privacy-table-wrap th{
  background:var(--brand-subtle);
  color:var(--text-primary);
  font:700 12px/1.3 var(--font-mono);
  letter-spacing:.08em;
  text-transform:uppercase;
}

.privacy-table-wrap td:first-child{
  color:var(--text-primary);
  font-weight:700;
}

.privacy-table-wrap tbody tr:last-child td{
  border-bottom:0;
}

.contact-block{
  display:grid;
  gap:8px;
  margin-top:16px;
  padding:14px 16px;
  border-left:3px solid var(--brand);
  border-radius:var(--radius-sm);
  background:var(--brand-subtle);
}

.contact-block a{
  color:var(--brand);
  text-decoration:none;
  font:700 14px/1.6 var(--font-mono);
}

.contact-block a:hover{
  text-decoration:underline;
}

.document-footer{
  display:flex;
  justify-content:space-between;
  gap:20px;
  padding:16px 38px;
  border-top:1px solid var(--border);
  background:var(--surface);
  color:var(--text-muted);
  font:600 var(--text-xs)/1.3 var(--font-mono);
  letter-spacing:.08em;
}

html[data-theme="dark"] .privacy-page,
html.dark .privacy-page,
body.dark .privacy-page{
  background:var(--background-base);
  color:var(--text-primary);
}

html[data-theme="dark"] .privacy-content,
html.dark .privacy-content,
body.dark .privacy-content{
  background:
    radial-gradient(circle at 90% 5%,var(--brand-soft),transparent 26%),
    var(--background-base);
}

html[data-theme="dark"] .privacy-sidebar,
html.dark .privacy-sidebar,
body.dark .privacy-sidebar{
  background:rgba(17,26,33,.82);
  border-color:var(--border);
}

html[data-theme="dark"] .privacy-sidebar>a,
html.dark .privacy-sidebar>a,
body.dark .privacy-sidebar>a{
  color:#9eaca6;
}

html[data-theme="dark"] .privacy-sidebar>a:hover,
html.dark .privacy-sidebar>a:hover,
body.dark .privacy-sidebar>a:hover,
html[data-theme="dark"] .privacy-sidebar>a.active,
html.dark .privacy-sidebar>a.active,
body.dark .privacy-sidebar>a.active{
  color:var(--brand);
}

html[data-theme="dark"] .privacy-document,
html.dark .privacy-document,
body.dark .privacy-document{
  background:var(--card);
  border-color:var(--border);
  box-shadow:0 18px 55px var(--shadow-md);
}

html[data-theme="dark"] .document-intro,
html.dark .document-intro,
body.dark .document-intro{
  background:
    linear-gradient(135deg,var(--brand-soft),transparent 42%),
    var(--card);
  border-color:var(--border);
}

html[data-theme="dark"] .document-intro h2,
html.dark .document-intro h2,
body.dark .document-intro h2{
  color:#f2f7f4;
}

html[data-theme="dark"] .document-notice,
html.dark .document-notice,
body.dark .document-notice{
  background:var(--brand-subtle);
  border-color:var(--border);
}

html[data-theme="dark"] .document-notice strong,
html.dark .document-notice strong,
body.dark .document-notice strong{
  color:#e9f3ef;
}

html[data-theme="dark"] .document-notice p,
html.dark .document-notice p,
body.dark .document-notice p{
  color:#aebbb6;
}

html[data-theme="dark"] .privacy-section,
html.dark .privacy-section,
body.dark .privacy-section{
  border-color:var(--border);
}

html[data-theme="dark"] .privacy-copy h3,
html.dark .privacy-copy h3,
body.dark .privacy-copy h3,
html[data-theme="dark"] .privacy-copy h4,
html.dark .privacy-copy h4,
body.dark .privacy-copy h4,
html[data-theme="dark"] .privacy-copy strong,
html.dark .privacy-copy strong,
body.dark .privacy-copy strong{
  color:#f2f7f4;
}

html[data-theme="dark"] .privacy-copy p,
html.dark .privacy-copy p,
body.dark .privacy-copy p{
  color:#aebbb6;
}

html[data-theme="dark"] .privacy-copy li,
html.dark .privacy-copy li,
body.dark .privacy-copy li{
  color:#b4c0bb;
}

html[data-theme="dark"] .privacy-table-wrap,
html.dark .privacy-table-wrap,
body.dark .privacy-table-wrap,
html[data-theme="dark"] .privacy-table-wrap th,
html.dark .privacy-table-wrap th,
body.dark .privacy-table-wrap th,
html[data-theme="dark"] .privacy-table-wrap td,
html.dark .privacy-table-wrap td,
body.dark .privacy-table-wrap td{
  border-color:var(--border);
}

html[data-theme="dark"] .privacy-table-wrap th,
html.dark .privacy-table-wrap th,
body.dark .privacy-table-wrap th{
  background:var(--brand-soft);
  color:#f2f7f4;
}

html[data-theme="dark"] .privacy-table-wrap td,
html.dark .privacy-table-wrap td,
body.dark .privacy-table-wrap td{
  color:#b4c0bb;
}

html[data-theme="dark"] .privacy-table-wrap td:first-child,
html.dark .privacy-table-wrap td:first-child,
body.dark .privacy-table-wrap td:first-child{
  color:#f2f7f4;
}

html[data-theme="dark"] .document-footer,
html.dark .document-footer,
body.dark .document-footer{
  background:var(--surface-2);
  border-color:var(--border);
}

html[data-theme="dark"] .contact-block,
html.dark .contact-block,
body.dark .contact-block{
  background:var(--brand-soft);
}

@media(max-width:900px){
  .privacy-container{
    width:min(100% - 32px,720px);
  }

  .privacy-hero{
    min-height:360px;
  }

  .privacy-hero-inner{
    padding:68px 0 62px;
  }

  .privacy-layout{
    display:block;
  }

  .privacy-sidebar{
    position:static;
    display:flex;
    align-items:center;
    gap:18px;
    overflow-x:auto;
    margin-bottom:20px;
    padding:13px 15px;
    white-space:nowrap;
  }

  .sidebar-label{
    flex:0 0 auto;
    margin:0;
  }

  .privacy-sidebar>a{
    display:flex;
    gap:7px;
    flex:0 0 auto;
    padding:0;
  }

  .sidebar-note{
    display:none;
  }
}

@media(max-width:620px){
  .privacy-container{
    width:calc(100% - 24px);
  }

  .privacy-hero-inner{
    padding:58px 0 52px;
  }

  .privacy-hero h1{
    margin-top:15px;
    font-size:clamp(42px,14vw,58px);
  }

  .privacy-hero p{
    font-size:15px;
    line-height:1.7;
  }

  .privacy-hero-meta{
    gap:10px 18px;
    margin-top:22px;
  }

  .privacy-content{
    padding:36px 0 60px;
  }

  .privacy-sidebar{
    gap:15px;
    margin-bottom:14px;
  }

  .privacy-document{
    border-radius:var(--radius-sm);
  }

  .document-intro{
    display:block;
    padding:25px 19px 23px;
  }

  .document-intro h2{
    font-size:22px;
  }

  .document-date{
    display:block;
    margin-top:14px;
  }

  .document-notice{
    padding:18px 19px;
  }

  .privacy-section{
    grid-template-columns:31px minmax(0,1fr);
    gap:10px;
    padding:25px 19px;
  }

  .privacy-index{
    font-size:11px;
  }

  .privacy-copy h3{
    margin-bottom:11px;
    font-size:19px;
  }

  .privacy-copy h4{
    font-size:16px;
  }

  .privacy-copy p{
    font-size:15px;
    line-height:1.75;
  }

  .privacy-copy li{
    padding-left:20px;
    font-size:15px;
    line-height:1.7;
  }

  .privacy-table-wrap th{
    font-size:11px;
  }

  .privacy-table-wrap td{
    font-size:14px;
  }

  .contact-block a{
    font-size:13px;
  }

  .document-footer{
    padding:14px 19px;
    font-size:10px;
  }
}

@media(prefers-reduced-motion:reduce){
  .privacy-page *{
    scroll-behavior:auto!important;
    transition:none!important;
  }
}
.privacy-primary-button{
  min-height:46px;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:var(--text-xs);
  padding:0 var(--text-xl);
  border:1px solid var(--brand);
  border-radius:var(--radius-sm);
  background:var(--brand);
  color:#fff;
  text-decoration:none;
  font:600 var(--text-sm)/1 var(--font-ui);
  box-shadow:none;
  transition:background .2s ease,border-color .2s ease,transform .2s ease,box-shadow .2s ease;
}
.privacy-primary-button:hover{
  background:var(--brand-hover);
  border-color:var(--brand-hover);
  color:#fff;
  transform:translateY(-2px);
  box-shadow:var(--shadow-green);
}
.privacy-primary-button:focus-visible{
  outline:2px solid var(--brand);
  outline-offset:3px;
}
.privacy-primary-button:active{
  transform:translateY(0);
}
`;