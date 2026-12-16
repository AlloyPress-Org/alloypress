import type { Metadata } from "next";
import Script from "next/script";
import { notFound } from "next/navigation";
import { withDefaultSocial } from "@/lib/seo/metadata";
import { createBreadcrumbSchema } from "@/lib/seo/schema";
import ApplicationForm, { type Question } from "./application-form";
import "./careers.css";

/* -------------------------------------------------------------------------
   Types
   ------------------------------------------------------------------------- */

type Responsibility = { heading: string; items: string[] };

type Job = {
  slug: string;
  status: "open" | "closed";
  title: string;
  summary: string;
  skills: string[];
  allSkills: string[];
  experience: string;
  employmentType: string;
  workMode: string;
  pay?: string;
  intro: string;
  beforeYouApply: string;
  task?: string;
  responsibilities: Responsibility[];
  mustHave: string[];
  goodToHave: string[];
  questions: Question[];
};

type IconName = "tools" | "growth" | "place" | "time";

type PageProps = {
  searchParams: Promise<{ role?: string }>;
};

/* -------------------------------------------------------------------------
   Content
   ------------------------------------------------------------------------- */

const CONTACT_EMAIL = "contact@alloypress.com";
const HIRING_NOTE = "Hiring now: people who live in Tamil Nadu, India.";

const jobs: Job[] = [
  {
    slug: "content-writer",
    status: "open",
    title: "Content Writer (AI tools and SEO)",
    summary:
      "Test AI tools and write honest, useful content for readers around the world.",
    skills: [
      "SEO and keyword research",
      "Writing for a global audience",
      "AI tool testing",
    ],
    allSkills: [
      "SEO and keyword research",
      "Search intent",
      "On-page SEO",
      "Internal linking",
      "Topic research",
      "Fact-checking",
      "Explaining technical topics simply",
      "Writing for a global audience",
      "Tone matching",
      "Headlines and hooks",
      "Editing and proofreading",
      "AI tool testing",
      "Prompting",
      "Using AI responsibly",
      "Screenshots and basic image editing",
      "Google Search Console",
      "Google Analytics 4",
      "Refreshing older content",
      "Publishing in a CMS",
      "Meeting deadlines",
    ],
    experience: "1+ year of content writing",
    employmentType: "Full-time",
    workMode: "Remote, hybrid or office, in Tamil Nadu",
    intro:
      "You will use AI tools yourself, judge what they produce, and turn that into clear, honest content that helps readers around the world.",
    beforeYouApply:
      "Spend some time on our website. Read a few articles to see what we cover, how we test and how we write.",
    responsibilities: [
      {
        heading: "Test and write",
        items: [
          "Test AI tools on real tasks, noting output quality, limits, pricing and bugs",
          "Write the kinds of content you see on AlloyPress, from reviews and comparisons to tutorials and news",
          "Back up what you say with screenshots and sample outputs",
          "Write for a worldwide audience, in clear English and a tone that suits readers from different countries",
          "Make every piece useful: help readers learn, solve a problem, save time or get something done",
          "Edit and proofread your work before it goes out",
        ],
      },
      {
        heading: "Plan and grow",
        items: [
          "Find topics through keyword research, competitor gaps and what is new in AI",
          "Match each article to search intent, and structure it so readers and AI assistants can pull clear answers",
          "Handle on-page SEO: titles, meta descriptions, headings, internal links and image alt text",
          "Update and revamp older articles as tools change",
          "Track pages in Google Search Console and Google Analytics, and act on what the numbers show",
        ],
      },
    ],
    mustHave: [
      "Clear, natural written English that readers in any country can follow",
      "Good working knowledge of SEO: keyword research, search intent and on-page SEO",
      "The ability to understand an audience and match your tone to it",
      "Strong research and fact-checking habits, with reliable sources",
      "The skill to explain technical things simply",
      "Strong headlines and openings that draw readers in without overpromising",
      "Original work, with careful editing and attention to detail",
      "Ability to read Google Search Console and Google Analytics and act on what they show",
      "Real curiosity about AI: you try new tools and keep learning how they work",
      "Using AI as a helper while checking every claim and rewriting in your own words",
      "Meeting deadlines and acting on feedback",
    ],
    goodToHave: [
      "Experience with Ahrefs, Semrush, Ubersuggest or a similar SEO tool",
      "Experience publishing in a CMS such as WordPress",
      "Basic image editing for screenshots and featured images",
      "Published work in AI, SaaS or technology",
      "Experience writing for an international audience",
      "Planning related articles as a topic cluster",
      "A basic idea of how AI tools and language models work",
      "Making simple comparison tables and charts",
    ],
    questions: [
      {
        name: "sample1",
        label: "Writing sample 1 (link)",
        type: "url",
        required: true,
        hint: "A published article or a public Google Doc.",
      },
      { name: "sample2", label: "Writing sample 2 (link)", type: "url" },
      { name: "sample3", label: "Writing sample 3 (link)", type: "url" },
      {
        name: "seoTools",
        label: "Tools you have used",
        type: "checks",
        options: [
          "Google Search Console",
          "Google Analytics 4",
          "Ahrefs",
          "Semrush",
          "Ubersuggest",
          "WordPress or another CMS",
          "Other",
        ],
      },
      {
        name: "seoResult",
        label:
          "An article you wrote or updated that gained traffic or rankings. What did you do?",
        type: "textarea",
        hint: "Add numbers if you have them.",
      },
      {
        name: "siteFeedback",
        label: "Read one AlloyPress article. What would you improve in it?",
        type: "textarea",
      },
      {
        name: "toolTest",
        label:
          "Pick one AI tool you used recently. What did it do well, and where did it fail?",
        type: "textarea",
        required: true,
        hint: "100 to 200 words, in your own words.",
      },
    ],
  },
  {
    slug: "social-media-manager",
    status: "open",
    title: "Social Media Manager and Content Creator",
    summary:
      "Shoot, edit and post videos and posts that teach our audience something useful, with our guidance.",
    skills: [
      "On-camera and video editing",
      "AI tool testing",
      "YouTube, Instagram, LinkedIn, X",
    ],
    allSkills: [
      "Video shooting",
      "On-camera presenting",
      "Scriptwriting",
      "Video editing",
      "AI video tools",
      "Thumbnails and graphics",
      "Hooks and captions",
      "YouTube long-form videos",
      "Shorts and Reels",
      "YouTube",
      "Instagram",
      "LinkedIn",
      "X",
      "Pinterest",
      "Image, text and carousel posts",
      "Content calendar",
      "Community management",
      "Platform analytics",
      "Repurposing website content",
      "AI tool testing",
      "Following guidance and feedback",
      "Posting consistently",
    ],
    experience: "Proven video editing, on-camera and posting experience",
    employmentType: "Full-time",
    workMode: "Remote, hybrid or office, in Tamil Nadu",
    intro:
      "You will run AlloyPress on social media: test AI tools and their new features, then shoot, edit and post content that helps our followers learn, solve problems, save time, earn money or get things done. We set the direction and review your work. You bring the energy to create and post regularly.",
    beforeYouApply:
      "Spend some time on our website and social channels, so you know what we cover and who we are trying to help.",
    task: "If you are shortlisted, you will test one AI tool and post a short video about it. The task is unpaid and we never use it in our own work.",
    responsibilities: [
      {
        heading: "Create",
        items: [
          "Test AI tools and the new features of popular AI tools, and show what you find",
          "Shoot, present and edit videos, full-length for YouTube and short for Shorts and Reels",
          "Use AI tools in your editing where they help",
          "Create image posts, text posts, carousels and threads",
          "Turn our website content into posts made for each platform, and create original content just for followers",
          "Design thumbnails and graphics",
        ],
      },
      {
        heading: "Manage and grow",
        items: [
          "Publish on YouTube, Instagram, LinkedIn, X and other popular platforms",
          "Work from our content direction, and share ideas of your own",
          "Keep a posting schedule and publish consistently",
          "Reply to comments and messages, and build a community",
          "Check what works on each platform and report it, so we can improve together",
        ],
      },
    ],
    mustHave: [
      "Prior experience editing videos with video editing tools",
      "Experience editing or creating videos with AI tools",
      "Experience shooting video and being on camera",
      "Experience posting on social media, whether for a brand or your own accounts",
      "Good knowledge of how YouTube, Instagram, LinkedIn, X and other popular platforms work, and what each audience expects",
      "Real interest in testing new AI tools and the latest features of popular ones",
      "A personal drive to create and post regularly, and to educate and give value to the audience",
      "Clear spoken English, and the ability to write scripts, hooks and captions",
      "Ability to read platform analytics and act on them",
      "Openness to guidance and feedback, and reliability in keeping to a posting schedule",
    ],
    goodToHave: [
      "Experience growing a YouTube channel or another account",
      "Voice-over experience",
      "Designing in Canva or Figma",
      "Knowledge of YouTube and Pinterest SEO",
      "Making image posts, carousels and text posts",
      "Experience replying to comments and building a community",
    ],
    questions: [
      {
        name: "editedVideo",
        label: "A video you edited (link)",
        type: "url",
        required: true,
        hint: "A published video, or a private link we can open.",
      },
      {
        name: "cameraVideo",
        label: "A video where you are on camera (link)",
        type: "url",
        required: true,
      },
      {
        name: "aiVideo",
        label: "A video you made or edited with AI tools (link)",
        type: "url",
        required: true,
      },
      {
        name: "aiEditing",
        label: "Which AI tools have you used for video, and for what?",
        type: "textarea",
        required: true,
      },
      {
        name: "tools",
        label: "Video editing and design tools you use",
        type: "text",
        required: true,
      },
      {
        name: "accounts",
        label: "Social accounts you run or have managed",
        type: "textarea",
        required: true,
        hint: "One link per line, with your role on each.",
      },
      {
        name: "platforms",
        label: "Platforms you have posted on",
        type: "checks",
        options: [
          "YouTube",
          "Instagram",
          "LinkedIn",
          "X",
          "Facebook",
          "Pinterest",
          "TikTok",
          "Threads",
          "Other",
        ],
      },
      {
        name: "growth",
        label: "A result you are proud of. What did you do?",
        type: "textarea",
        hint: "Views, followers, engagement or clicks.",
      },
      {
        name: "idea",
        label:
          "Pick one AI tool or feature. How would you show it in a YouTube video and a Short that leads to it?",
        type: "textarea",
        required: true,
        hint: "Include the opening hook and what the viewer gains.",
      },
    ],
  },
];

const glance: [string, string][] = [
  ["You will", "Test AI tools and create content about them"],
  ["Job type", "Full-time"],
  ["Work from", "Remote, hybrid or office, in Tamil Nadu"],
  ["You get", "AI tool access and room to grow"],
];

const perks: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "tools",
    title: "AI tools to work with",
    text: "Paid access when your testing needs it, and free access to try tools whenever possible.",
  },
  {
    icon: "growth",
    title: "Room to learn and grow",
    text: "You learn by doing: new AI tools, real articles and videos, and results you can measure.",
  },
  {
    icon: "place",
    title: "Remote, hybrid or office",
    text: "Both roles are full-time and open to people living in Tamil Nadu. Tell us in the form which setup you prefer.",
  },
  {
    icon: "time",
    title: "Clear working hours",
    text: "Hours are fixed. Flexible hours may be possible for some people, after we assess the role and your work.",
  },
];

const topics = [
  "Best-of lists",
  "Reviews",
  "Comparisons",
  "Alternatives",
  "Tutorials",
  "AI news",
  "YouTube videos",
  "Shorts and Reels",
  "Social posts",
];

const hiringSteps = [
  {
    title: "Apply",
    text: "Send the form with your resume and work samples.",
  },
  {
    title: "Review",
    text: "We read your work first. Shortlisted people hear from us by email.",
  },
  {
    title: "Short task",
    text: "An unpaid task to see how you work. We never use it in our own work.",
  },
  {
    title: "Interview",
    text: "We talk about your task, your goals and how we would work together.",
  },
];

const faqs = [
  {
    q: "Can I work remotely?",
    a: "Remote, hybrid and office setups are possible. Choose your preference when you apply.",
  },
  {
    q: "Where are you hiring?",
    a: "For now we are hiring only people who live in Tamil Nadu, India. The form asks you to confirm this.",
  },
  {
    q: "Are the hours flexible?",
    a: "Working hours are fixed by default. Flexibility may be possible for some people, after we assess the role and your capabilities.",
  },
  {
    q: "Do I need to be an AI expert?",
    a: "No. You need to be curious, willing to test tools yourself and keen to keep learning.",
  },
  {
    q: "Do I have to pay anything to apply?",
    a: "No. We never ask applicants for a fee.",
  },
];

const iconPaths: Record<IconName, string> = {
  tools: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16v5M16.5 18.5h5",
  growth: "M3 17l6-6 4 4 8-8M15 7h6v6",
  place: "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6",
  time: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3.5 2",
};

/* -------------------------------------------------------------------------
   Helpers
   ------------------------------------------------------------------------- */

const openJobs = () => jobs.filter((job) => job.status === "open");
const findJob = (slug?: string) => jobs.find((job) => job.slug === slug);
const roleHref = (slug: string) => `/careers?role=${slug}`;

/* -------------------------------------------------------------------------
   Metadata
   ------------------------------------------------------------------------- */

export async function generateMetadata({
  searchParams,
}: PageProps): Promise<Metadata> {
  const { role } = await searchParams;
  const job = findJob(role);

  if (job) {
    return withDefaultSocial(
      {
        title: `${job.title} | Careers`,
        description: job.summary,
        alternates: { canonical: roleHref(job.slug) },
      },
      roleHref(job.slug)
    );
  }

  return withDefaultSocial(
    {
      title: "Careers",
      description:
        "Join AlloyPress, an independent AI publication for readers worldwide. See open roles for people who test AI tools and tell readers the truth.",
      alternates: { canonical: "/careers" },
    },
    "/careers"
  );
}

/* -------------------------------------------------------------------------
   Small components
   ------------------------------------------------------------------------- */

function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

function JobFacts({ job }: { job: Job }) {
  const facts = [
    job.experience,
    job.employmentType,
    job.workMode,
    job.pay,
  ].filter(Boolean) as string[];

  return (
    <ul className="ap-facts">
      {facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="ap-list">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------------
   Careers overview
   ------------------------------------------------------------------------- */

function CareersOverview() {
  const open = openJobs();

  return (
    <div className="ap-careers">
      <header className="ap-hero ap-wrap">
        <div>
          <h1>
            Try new AI tools. Tell people <span>the truth.</span>
          </h1>
          <p>
            Join AlloyPress, an independent AI publication for readers
            worldwide. We use a tool before we write about it.
          </p>
          <p className="ap-region">{HIRING_NOTE}</p>
          <a className="ap-button" href="#openings">
            {open.length
              ? `See ${open.length} open ${open.length === 1 ? "role" : "roles"}`
              : "Stay in touch"}
          </a>
        </div>

        <dl className="ap-glance">
          {glance.map(([term, detail]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{detail}</dd>
            </div>
          ))}
        </dl>
      </header>

      <section id="openings" className="ap-wrap ap-section">
        <h2>{open.length ? "Open roles" : "No open roles right now"}</h2>

        <div className="ap-roles">
          {open.map((job) => (
            <a className="ap-role" href={roleHref(job.slug)} key={job.slug}>
              <strong>{job.title}</strong>
              <span>{job.summary}</span>
              <ul>
                {job.skills.map((skill) => (
                  <li key={skill}>{skill}</li>
                ))}
              </ul>
              <small>
                {[job.experience, job.employmentType]
                  .filter(Boolean)
                  .join(", ")}
              </small>
              <em>View role and apply</em>
            </a>
          ))}
        </div>

        {!open.length && (
          <p>
            You can still send your resume to{" "}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        )}
      </section>

      <section className="ap-wrap ap-section">
        <h2>What you get</h2>
        <div className="ap-perks">
          {perks.map((perk) => (
            <div key={perk.title}>
              <Icon name={perk.icon} />
              <h3>{perk.title}</h3>
              <p>{perk.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="ap-wrap ap-section">
        <h2>Content that helps people</h2>
        <p className="ap-aim">
          Our aim is to give readers and followers real value: help them learn,
          solve a problem, save time, earn money, find a job or get things done.
        </p>
        <ul className="ap-topics">
          {topics.map((topic) => (
            <li key={topic}>{topic}</li>
          ))}
        </ul>
        <p className="ap-note">
          Every piece starts with hands-on testing, and says plainly where a
          tool falls short.
        </p>
      </section>

      <section className="ap-wrap ap-section">
        <h2>How hiring works</h2>
        <ol className="ap-steps">
          {hiringSteps.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="ap-wrap ap-section ap-faq">
        <h2>Common questions</h2>
        <div>
          {faqs.map((faq) => (
            <details key={faq.q}>
              <summary>{faq.q}</summary>
              <p>{faq.a}</p>
            </details>
          ))}
          <p className="ap-note">
            Something else? Email{" "}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------
   Role detail
   ------------------------------------------------------------------------- */

function RoleDetail({ job }: { job: Job }) {
  const isOpen = job.status === "open";

  return (
    <div className="ap-careers">
      <div className="ap-wrap">
        <p className="ap-back">
          <a href="/careers">All open roles</a>
        </p>

        <h1 className="ap-title">{job.title}</h1>
        <p className="ap-region">{HIRING_NOTE}</p>
        <p className="ap-lead">{job.intro}</p>

        <div className="ap-skills">
          <h2>Skills for this role</h2>
          <ul className="ap-chips">
            {job.allSkills.map((skill) => (
              <li key={skill}>{skill}</li>
            ))}
          </ul>
        </div>

        <div className="ap-layout">
          <aside>
            <JobFacts job={job} />

            {isOpen ? (
              <a className="ap-button" href="#apply">
                Apply for this role
              </a>
            ) : (
              <p className="ap-closed">
                This role is closed and is not taking applications.
              </p>
            )}

            <h2>What you get</h2>
            <ul className="ap-mini">
              {perks.map((perk) => (
                <li key={perk.title}>
                  <Icon name={perk.icon} />
                  {perk.title}
                </li>
              ))}
            </ul>
          </aside>

          <div className="ap-body">
            <div className="ap-before">
              <h3>Before you apply</h3>
              <p>
                {job.beforeYouApply}{" "}
                <a href="/" target="_blank" rel="noreferrer">
                  Explore alloypress.com
                </a>
              </p>
            </div>

            <h2>What you will do</h2>
            {job.responsibilities.map((group) => (
              <div key={group.heading}>
                <h3>{group.heading}</h3>
                <BulletList items={group.items} />
              </div>
            ))}

            {job.task && (
              <div className="ap-before">
                <h3>Short task</h3>
                <p>{job.task}</p>
              </div>
            )}

            <h2>What you need</h2>
            <BulletList items={job.mustHave} />

            <h2>Good to have</h2>
            <BulletList items={job.goodToHave} />

            {isOpen && (
              <div id="apply" className="ap-apply">
                <h2>Apply for this role</h2>
                <p>
                  Three short steps, about 10 minutes. Keep your resume and work
                  links ready.
                </p>
                <ApplicationForm
                  role={job.slug}
                  questions={job.questions}
                  contactEmail={CONTACT_EMAIL}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   Page
   ------------------------------------------------------------------------- */

export default async function CareersPage({ searchParams }: PageProps) {
  const { role } = await searchParams;
  const job = role ? findJob(role) : undefined;

  if (role && !job) notFound();

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@graph": [
      createBreadcrumbSchema([
        { name: "Home", url: "/" },
        { name: "Careers", url: "/careers" },
        ...(job ? [{ name: job.title, url: roleHref(job.slug) }] : []),
      ]),
    ],
  };

  return (
    <>
      <Script
        id="careers-breadcrumb-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      {job ? <RoleDetail job={job} /> : <CareersOverview />}
    </>
  );
}