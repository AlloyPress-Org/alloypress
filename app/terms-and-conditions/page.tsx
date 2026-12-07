import type { Metadata } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { createBreadcrumbSchema } from "@/lib/seo/schema";
import { withDefaultSocial } from "@/lib/seo/metadata";

export const metadata: Metadata = withDefaultSocial(
  {
    title: "Terms and Conditions",
    description:
      "Read the Terms and Conditions governing use of AlloyPress, including editorial independence, paid priority testing, payments, affiliate links, advertising, tools, intellectual property, liability, and governing law.",
    alternates: { canonical: "/terms-and-conditions" },
  },
  "/terms-and-conditions"
);

type Block =
  | { type: "p"; text: string }
  | { type: "contact" };

type TermsSection = {
  number: string;
  title: string;
  blocks: Block[];
};

const LAST_UPDATED = "December 6, 2026";
const LAST_UPDATED_SHORT = "DEC 6 · 2026";

const INTRO =
  "These Terms & Conditions (“Terms”) govern your use of alloypress.com (the “Site”), a website and brand operated from Tamil Nadu, India, and supported by NV Digital, a GST-registered business (“AlloyPress”, “we”, “us”). By using the Site you agree to these Terms and to our [Privacy Policy](/privacy-policy). If you do not agree, please do not use the Site. You must be at least 18 years old to use the Site.";

const termsSections: TermsSection[] = [
  {
    number: "01",
    title: "Use of the Site",
    blocks: [
      {
        type: "p",
        text: "You may use the Site only for lawful purposes. You must not misuse the Site, attempt unauthorized access, interfere with its operation, or overload it. You must not scrape, copy in bulk, or use automated tools to collect substantial parts of our content without our written permission.",
      },
    ],
  },
  {
    number: "02",
    title: "Editorial Independence",
    blocks: [
      {
        type: "p",
        text: "Our reviews, comparisons and rankings are based on our own testing and our judgment of usefulness. Payment from any company does not buy a positive review or a particular ranking.",
      },
    ],
  },
  {
    number: "03",
    title: "Paid Priority Testing & Listings",
    blocks: [
      {
        type: "p",
        text: "We test tools in our own queue, chosen on our own judgment. Some brands pay us to move their tool up the testing queue or to have it tested sooner. That payment buys speed and queue position only. It does not buy a favorable result, and we will report what we find.",
      },
      {
        type: "p",
        text: "Where a review or listing involved a paid priority, we will say so. We may decline any request that does not fit our coverage or standards.",
      },
    ],
  },
  {
    number: "04",
    title: "Payments, Taxes & Refunds",
    blocks: [
      {
        type: "p",
        text: "Fees, payment terms, taxes and any refund or cancellation terms for a paid service are agreed in writing with each brand, usually by email, before work begins. The invoice or written agreement will name the business or individual who issues it, and that party is the one you contract with for that engagement. Those terms apply to that engagement.",
      },
      {
        type: "p",
        text: "Payment is for the agreed service and not for a particular opinion, ranking or result. To ask about a payment or refund, email [contact@alloypress.com](mailto:contact@alloypress.com).",
      },
    ],
  },
  {
    number: "05",
    title: "Affiliate Disclosure",
    blocks: [
      {
        type: "p",
        text: "Some links on the Site are affiliate links, including through platforms such as Impact and PartnerStack. If you buy through them, we may earn a commission at no extra cost to you. This does not influence our editorial opinions.",
      },
    ],
  },
  {
    number: "06",
    title: "Advertising",
    blocks: [
      {
        type: "p",
        text: "The Site shows advertising served by third-party ad networks. We do not control or endorse the ads or advertisers and are not responsible for their products, claims or practices.",
      },
    ],
  },
  {
    number: "07",
    title: "Tools & Calculators",
    blocks: [
      {
        type: "p",
        text: "Tools on the Site are provided for general informational purposes. Their results may be inaccurate or incomplete, and they are not professional, legal, financial or technical advice. You are responsible for how you use the results.",
      },
      {
        type: "p",
        text: "We may change, limit or remove a tool at any time. You must not use automated means to misuse or overload a tool.",
      },
    ],
  },
  {
    number: "08",
    title: "Feedback & Submissions",
    blocks: [
      {
        type: "p",
        text: "If you send us feedback, comments or other material, you are responsible for it. It must be lawful, must not infringe anyone’s rights, and should not contain personal information.",
      },
      {
        type: "p",
        text: "You give us a free, worldwide, non-exclusive right to use, adapt and publish your feedback to operate and improve the Site, without naming you. We may remove any submission. You must not impersonate others.",
      },
    ],
  },
  {
    number: "09",
    title: "Intellectual Property",
    blocks: [
      {
        type: "p",
        text: "The AlloyPress name, logo, articles, graphics and other content are owned by us or our licensors and are protected by copyright, trademark and other laws. You may share short excerpts with a link back to the original page. Any other reproduction needs our written permission.",
      },
      {
        type: "p",
        text: "If you believe content on the Site infringes your rights, email [contact@alloypress.com](mailto:contact@alloypress.com) with the page address and details of your claim.",
      },
    ],
  },
  {
    number: "10",
    title: "Content Updates & Accuracy",
    blocks: [
      {
        type: "p",
        text: "Prices, features and other details of third-party products change, sometimes after we publish. We may update or remove content at any time. Content is provided for general information, and we do not guarantee it is complete, current or error-free.",
      },
    ],
  },
  {
    number: "11",
    title: "Third-Party Sites & Services",
    blocks: [
      {
        type: "p",
        text: "The Site links to third-party websites and services. We do not control them and are not responsible for their content, products or practices. Their own terms and privacy policies apply when you use them.",
      },
    ],
  },
  {
    number: "12",
    title: "Privacy & Cookies",
    blocks: [
      {
        type: "p",
        text: "Our [Privacy Policy](/privacy-policy) explains how we handle personal information, including our use of analytics and session replay tools. California and other US state residents can use our [Do Not Sell or Share My Personal Information](/do-not-sell-my-info) page.",
      },
    ],
  },
  {
    number: "13",
    title: "Disclaimer of Warranties",
    blocks: [
      {
        type: "p",
        text: "The Site and its content are provided “as is” and “as available”, without warranties of any kind, express or implied, including fitness for a particular purpose and non-infringement, to the fullest extent permitted by law.",
      },
    ],
  },
  {
    number: "14",
    title: "Limitation of Liability",
    blocks: [
      {
        type: "p",
        text: "To the fullest extent permitted by law, AlloyPress and its owners, employees and contributors are not liable for any indirect, incidental, special or consequential loss, or for loss of profits, revenue, data or goodwill, arising from your use of or inability to use the Site.",
      },
      {
        type: "p",
        text: "Our total liability for any claim relating to the Site or a paid service is limited to the amount you paid us for that service in the 12 months before the claim.",
      },
      {
        type: "p",
        text: "Nothing in these Terms excludes liability that cannot be excluded by law, or affects any mandatory consumer rights you have in your country.",
      },
    ],
  },
  {
    number: "15",
    title: "Indemnity",
    blocks: [
      {
        type: "p",
        text: "You agree to compensate us for losses, claims and costs (including reasonable legal fees) arising from your breach of these Terms or your misuse of the Site.",
      },
    ],
  },
  {
    number: "16",
    title: "Suspension & Termination",
    blocks: [
      {
        type: "p",
        text: "We may suspend or end your access to the Site or any paid service at any time if you breach these Terms or misuse the Site. Sections that by their nature should survive termination (such as intellectual property, disclaimers, liability and governing law) will survive.",
      },
    ],
  },
  {
    number: "17",
    title: "Governing Law & Disputes",
    blocks: [
      {
        type: "p",
        text: "These Terms are governed by the laws of India. Before starting any legal action, please contact us at [contact@alloypress.com](mailto:contact@alloypress.com) so we can try to resolve the matter informally within 30 days.",
      },
      {
        type: "p",
        text: "If it is not resolved, the courts at Thoothukudi or Tirunelveli, Tamil Nadu, India have exclusive jurisdiction, subject to any mandatory rights you have under the laws of your own country.",
      },
    ],
  },
  {
    number: "18",
    title: "General",
    blocks: [
      {
        type: "p",
        text: "If any part of these Terms is found unenforceable, the rest remains in effect. These Terms and the Privacy Policy are the entire agreement between you and us about the Site. You may not transfer your rights under these Terms. We are not responsible for delays or failures caused by events beyond our reasonable control. We may send notices to you by email or by posting on the Site.",
      },
    ],
  },
  {
    number: "19",
    title: "Changes to These Terms",
    blocks: [
      {
        type: "p",
        text: "We may update these Terms. The updated version will be posted here with a new “Last updated” date. Your continued use of the Site after the change means you accept the updated Terms. For material changes to a paid engagement, we will tell the brand concerned.",
      },
    ],
  },
  {
    number: "20",
    title: "Contact",
    blocks: [
      { type: "p", text: "AlloyPress, Tamil Nadu, India" },
      {
        type: "p",
        text: "**Email:** [contact@alloypress.com](mailto:contact@alloypress.com)",
      },
      {
        type: "p",
        text: "**Grievance Officer:** Zainab, Co-founder, [contact@alloypress.com](mailto:contact@alloypress.com)",
      },
    ],
  },
];

const breadcrumbSchema = {
  "@context": "https://schema.org",
  "@graph": [
    createBreadcrumbSchema([
      { name: "Home", url: "/" },
      { name: "Terms and Conditions", url: "/terms-and-conditions" },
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

    case "contact":
      return (
        <a
          key={index}
          className="terms-contact-link"
          href="mailto:contact@alloypress.com"
        >
          contact@alloypress.com ↗
        </a>
      );

    default:
      return null;
  }
}

export default function TermsPage() {
  return (
    <>
      <Script
        id="terms-breadcrumb-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbSchema),
        }}
      />
      <main className="terms-page">
        <style dangerouslySetInnerHTML={{ __html: styles }} />

        <section className="terms-hero">
          <div className="terms-hero-grid" aria-hidden="true" />
          <div className="terms-hero-glow" aria-hidden="true" />

          <div className="terms-container terms-hero-inner">
            <div className="terms-kicker">
              <span />
              LEGAL · ALLOYPRESS
            </div>

            <h1>
              Terms &amp;
              <br />
              <em>Conditions.</em>
            </h1>

            <p>
              The rules that apply when you use AlloyPress, read our coverage,
              or work with us.
            </p>

            <div className="terms-hero-meta">
              <span>DOCUMENT · TERMS-01</span>
              <span>LAST UPDATED · {LAST_UPDATED.toUpperCase()}</span>
            </div>
          </div>
        </section>

        <section className="terms-content">
          <div className="terms-container">
            <div className="terms-layout">
              <aside className="terms-sidebar" aria-label="Legal navigation">
                <div className="sidebar-label">LEGAL DOCUMENTS</div>

                <a className="active" href="#terms">
                  <span>01</span>
                  Terms &amp; Conditions
                </a>

                <a href="/privacy-policy">
                  <span>02</span>
                  Privacy Policy
                </a>

                <a href="/do-not-sell-my-info">
                  <span>03</span>
                  Do Not Sell My Info
                </a>

                <div className="sidebar-note">
                  <span className="note-dot" />
                  Questions?
                  <a href="mailto:contact@alloypress.com">
                    Contact AlloyPress ↗
                  </a>
                </div>
              </aside>

              <article id="terms" className="terms-document">
                <header className="document-intro">
                  <div>
                    <span className="document-label">
                      TERMS AND CONDITIONS
                    </span>
                    <h2>Terms that keep the publication straightforward.</h2>
                  </div>
                  <span className="document-date">{LAST_UPDATED_SHORT}</span>
                </header>

                <div className="document-notice">
                  <strong>Last Updated: {LAST_UPDATED}</strong>
                  <p>{renderInline(INTRO)}</p>
                </div>

                <div className="document-body">
                  {termsSections.map((section) => (
                    <section className="term-section" key={section.number}>
                      <div className="term-index">{section.number}</div>

                      <div className="term-copy">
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
                  <span>ALLOYPRESS · TERMS-01</span>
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
.terms-page{
  background:var(--background);
  color:var(--text-primary);
  overflow:hidden;
}

.terms-page *{box-sizing:border-box}

.terms-container{
  width:min(1160px,calc(100% - 48px));
  margin:0 auto;
}

.terms-hero{
  position:relative;
  overflow:hidden;
  min-height:410px;
  display:flex;
  align-items:center;
  background:var(--background);
  color:var(--text-primary);
  isolation:isolate;
}

.terms-hero-grid,.terms-hero-grid::after{display:none}

.terms-hero-glow{
  position:absolute;
  width:620px;
  height:360px;
  right:-180px;
  top:-130px;
  background:radial-gradient(circle,var(--brand-soft),transparent 68%);
  filter:blur(10px);
}

.terms-hero-inner{
  position:relative;
  z-index:2;
  padding:82px 0 76px;
}

.terms-kicker{
  display:flex;
  align-items:center;
  gap:9px;
  color:var(--brand);
  font:700 var(--text-xs)/1.2 var(--font-mono);
  letter-spacing:.12em;
}

.terms-kicker span{
  width:6px;
  height:6px;
  flex:0 0 6px;
  border-radius:50%;
  background:var(--brand);
  box-shadow:0 0 0 5px var(--brand-soft);
}

.terms-hero h1{
  max-width:800px;
  margin:18px 0 16px;
  color:var(--text-primary);
  font:700 clamp(48px,7vw,78px)/.99 var(--font-ui);
  letter-spacing:-.065em;
}

.terms-hero h1 em{
  color:var(--brand);
  font-style:normal;
}

.terms-hero p{
  max-width:690px;
  margin:0;
  color:var(--text-secondary);
  font:400 var(--text-lg)/1.75 var(--font-body);
}

.terms-hero-meta{
  display:flex;
  flex-wrap:wrap;
  gap:24px;
  margin-top:28px;
  color:var(--text-muted);
  font:600 var(--text-xs)/1.3 var(--font-mono);
  letter-spacing:.08em;
}

.terms-content{
  padding:72px 0 100px;
  background:
    linear-gradient(rgba(255,255,255,.6),rgba(255,255,255,.6)),
    radial-gradient(circle at 90% 5%,var(--brand-soft),transparent 26%);
}

.terms-layout{
  display:grid;
  grid-template-columns:210px minmax(0,1fr);
  gap:36px;
  align-items:start;
}

.terms-sidebar{
  position:sticky;
  top:96px;
  padding:20px 18px;
  border:1px solid var(--border);
  border-radius:var(--radius-md);
  background:rgba(255,255,255,.72);
  backdrop-filter:blur(12px);
}

.sidebar-label{
  margin-bottom:14px;
  color:var(--text-muted);
  font:700 var(--text-xs)/1.3 var(--font-mono);
  letter-spacing:.08em;
}

.terms-sidebar>a{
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

.terms-sidebar>a span{
  color:var(--text-muted);
  font:700 11px/1 var(--font-mono);
}

.terms-sidebar>a:hover,
.terms-sidebar>a.active{
  color:var(--brand);
}

.terms-sidebar>a.active span{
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

.terms-document{
  overflow:hidden;
  border:1px solid var(--border);
  border-radius:var(--radius-lg);
  background:var(--card);
  box-shadow:0 18px 55px var(--shadow-sm);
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

.document-notice p a{
  color:var(--brand);
  text-decoration:underline;
  text-underline-offset:3px;
}

.term-section{
  display:grid;
  grid-template-columns:58px minmax(0,1fr);
  gap:20px;
  padding:34px 38px;
  border-bottom:1px solid var(--border);
}

.term-section:last-child{
  border-bottom:0;
}

.term-index{
  display:flex;
  align-items:flex-start;
  justify-content:flex-start;
  padding-top:4px;
  color:var(--brand);
  font:700 var(--text-xs)/1.2 var(--font-mono);
}

.term-copy h3{
  margin:0 0 13px;
  color:var(--text-primary);
  font:700 20px/1.35 var(--font-ui);
  letter-spacing:-.025em;
}

.term-copy p{
  max-width:820px;
  margin:0 0 12px;
  color:var(--text-secondary);
  font:400 var(--text-md)/1.82 var(--font-body);
}

.term-copy strong{
  color:var(--text-primary);
  font-weight:700;
}

.term-copy p a{
  color:var(--brand);
  text-decoration:underline;
  text-underline-offset:3px;
}

.term-copy p a:hover{
  text-decoration:none;
}

.term-copy>*:last-child{
  margin-bottom:0;
}

.terms-contact-link{
  display:inline-flex;
  margin-top:10px;
  color:var(--brand);
  text-decoration:none;
  font:700 14px/1.5 var(--font-mono);
}

.terms-contact-link:hover{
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

html[data-theme="dark"] .terms-page,
html.dark .terms-page,
body.dark .terms-page{
  background:var(--background-base);
  color:var(--text-primary);
}

html[data-theme="dark"] .terms-content,
html.dark .terms-content,
body.dark .terms-content{
  background:
    radial-gradient(circle at 90% 5%,var(--brand-soft),transparent 26%),
    var(--background-base);
}

html[data-theme="dark"] .terms-sidebar,
html.dark .terms-sidebar,
body.dark .terms-sidebar{
  background:rgba(17,26,33,.82);
  border-color:var(--border);
}

html[data-theme="dark"] .terms-sidebar>a,
html.dark .terms-sidebar>a,
body.dark .terms-sidebar>a{
  color:var(--text-secondary);
}

html[data-theme="dark"] .terms-sidebar>a:hover,
html.dark .terms-sidebar>a:hover,
body.dark .terms-sidebar>a:hover,
html[data-theme="dark"] .terms-sidebar>a.active,
html.dark .terms-sidebar>a.active,
body.dark .terms-sidebar>a.active{
  color:var(--brand);
}

html[data-theme="dark"] .terms-document,
html.dark .terms-document,
body.dark .terms-document{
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
  color:var(--text-primary);
}

html[data-theme="dark"] .document-notice,
html.dark .document-notice,
body.dark .document-notice{
  background:var(--brand-subtle);
  border-color:var(--border);
}

html[data-theme="dark"] .term-section,
html.dark .term-section,
body.dark .term-section{
  border-color:var(--border);
}

html[data-theme="dark"] .term-copy h3,
html.dark .term-copy h3,
body.dark .term-copy h3,
html[data-theme="dark"] .term-copy strong,
html.dark .term-copy strong,
body.dark .term-copy strong{
  color:var(--text-primary);
}

html[data-theme="dark"] .term-copy p,
html.dark .term-copy p,
body.dark .term-copy p{
  color:var(--text-secondary);
}

html[data-theme="dark"] .document-footer,
html.dark .document-footer,
body.dark .document-footer{
  background:var(--surface-2);
  border-color:var(--border);
}

@media(max-width:900px){
  .terms-container{
    width:min(100% - 32px,720px);
  }

  .terms-hero{
    min-height:360px;
  }

  .terms-hero-inner{
    padding:68px 0 62px;
  }

  .terms-layout{
    display:block;
  }

  .terms-sidebar{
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

  .terms-sidebar>a{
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
  .terms-container{
    width:calc(100% - 24px);
  }

  .terms-hero{
    min-height:0;
  }

  .terms-hero-inner{
    padding:58px 0 52px;
  }

  .terms-hero h1{
    margin-top:15px;
    font-size:clamp(42px,14vw,58px);
  }

  .terms-hero p{
    font-size:15px;
    line-height:1.7;
  }

  .terms-hero-meta{
    gap:10px 18px;
    margin-top:22px;
  }

  .terms-content{
    padding:36px 0 60px;
  }

  .terms-sidebar{
    gap:15px;
    margin-bottom:14px;
  }

  .terms-document{
    border-radius:var(--radius-sm);
  }

  .document-intro{
    display:block;
    padding:25px 19px 23px;
  }

  .document-intro h2{
    font-size:23px;
  }

  .document-date{
    display:block;
    margin-top:14px;
  }

  .document-notice{
    padding:18px 19px;
  }

  .document-notice p{
    font-size:15px;
    line-height:1.75;
  }

  .term-section{
    grid-template-columns:31px minmax(0,1fr);
    gap:10px;
    padding:25px 19px;
  }

  .term-index{
    font-size:11px;
  }

  .term-copy h3{
    margin-bottom:11px;
    font-size:19px;
  }

  .term-copy p{
    font-size:15px;
    line-height:1.75;
  }

  .terms-contact-link{
    font-size:13px;
  }

  .document-footer{
    padding:14px 19px;
    font-size:10px;
  }
}

@media(prefers-reduced-motion:reduce){
  .terms-page *{
    scroll-behavior:auto!important;
    transition:none!important;
  }
}

.terms-page .terms-hero p,
.terms-page .term-copy p,
.terms-page .terms-sidebar>a,
.terms-page .sidebar-note {
  color:var(--text-secondary);
  opacity:1;
}

.terms-page .terms-hero h1,
.terms-page .document-intro h2,
.terms-page .term-copy h3,
.terms-page .document-notice strong {
  color:var(--text-primary);
}

.terms-page .terms-contact-link {
  color:var(--brand);
}

.terms-page .terms-contact-link:hover {
  color:var(--brand-hover);
}

.terms-page .document-footer {
  background:var(--surface);
  color:var(--text-muted);
}
`;