"use client";

import {
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";

export type Question = {
  name: string;
  label: string;
  type: "text" | "email" | "tel" | "url" | "textarea" | "select" | "checks";
  required?: boolean;
  hint?: string;
  options?: string[];
};

type Section = { title: string; fields: Question[] };

type ApplicationFormProps = {
  role: string;
  questions: Question[];
  contactEmail: string;
};

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

type Errors = Record<string, string>;

const MAX_FILE_MB = 4;
const STEP_LABELS = ["About you", "Experience", "Your work"];
const REGION = "Tamil Nadu";
const REGION_YES = "Yes, I live in Tamil Nadu";

const AI_TOOLS = [
  "Claude",
  "Claude Code",
  "ChatGPT",
  "Codex",
  "Gemini",
  "Antigravity",
  "Claude Duet",
  "Notion AI",
  "CapCut",
  "Canva",
  "Other",
];

const SECTIONS: Section[] = [
  {
    title: "About you",
    fields: [
      { name: "fullName", label: "Full name", type: "text", required: true },
      { name: "email", label: "Email", type: "email", required: true },
      {
        name: "phone",
        label: "Mobile number",
        type: "tel",
        required: true,
        hint: "10 digits. We add +91 for you.",
      },
      {
        name: "basedIn",
        label: `Do you live in ${REGION}?`,
        type: "select",
        required: true,
        options: [REGION_YES, "No"],
        hint: `We are hiring only in ${REGION} for now.`,
      },
      { name: "city", label: "City or town", type: "text", required: true },
    ],
  },
  {
    title: "Languages",
    fields: [
      {
        name: "nativeLanguage",
        label: "Native language",
        type: "text",
        required: true,
      },
      {
        name: "english",
        label: "Your English level",
        type: "select",
        required: true,
        options: ["Native", "Fluent", "Professional working", "Basic"],
      },
      {
        name: "otherLanguages",
        label: "Other languages you can create content in",
        type: "text",
      },
    ],
  },
  {
    title: "Experience and availability",
    fields: [
      {
        name: "experience",
        label: "Relevant experience",
        type: "select",
        required: true,
        options: [
          "Less than 1 year",
          "1 to 2 years",
          "2 to 4 years",
          "More than 4 years",
        ],
      },
      { name: "currentRole", label: "Current role or occupation", type: "text" },
      {
        name: "startDate",
        label: "When can you start?",
        type: "select",
        required: true,
        options: [
          "Immediately",
          "Within 2 weeks",
          "Within 1 month",
          "More than 1 month",
        ],
      },
      {
        name: "workSetup",
        label: "Preferred work setup",
        type: "select",
        required: true,
        options: ["Remote", "Hybrid", "Office", "Any of these"],
      },
      {
        name: "expectedPay",
        label: "Expected monthly pay, with currency",
        type: "text",
      },
      { name: "linkedin", label: "LinkedIn profile (link)", type: "url" },
      {
        name: "aiTools",
        label: "AI tools you use often",
        type: "checks",
        required: true,
        options: AI_TOOLS,
      },
    ],
  },
];

const CLOSING_QUESTIONS: Question[] = [
  {
    name: "whyUs",
    label: "Why do you want to work with AlloyPress?",
    type: "textarea",
    required: true,
  },
  {
    name: "heardFrom",
    label: "Where did you hear about this role?",
    type: "select",
    options: [
      "AlloyPress website",
      "LinkedIn",
      "X",
      "Instagram",
      "A friend or referral",
      "Job board",
      "Other",
    ],
  },
];

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Returns the message for one control, or "" when it is valid. */
function checkControl(control: Control) {
  const value = control.value.trim();
  const type =
    control instanceof HTMLInputElement
      ? control.type
      : control instanceof HTMLSelectElement
        ? "select"
        : "textarea";

  if (type === "file") {
    const file = (control as HTMLInputElement).files?.[0];

    if (!file) return control.required ? "Attach your resume." : "";
    if (!/\.(pdf|docx?)$/i.test(file.name)) {
      return "Choose a PDF, DOC or DOCX file.";
    }

    return file.size > MAX_FILE_MB * 1024 * 1024
      ? `This file is over ${MAX_FILE_MB} MB. Choose a smaller one.`
      : "";
  }

  if (type === "checkbox") {
    return control.required && !(control as HTMLInputElement).checked
      ? "Tick this box to continue."
      : "";
  }

  if (!value) {
    if (!control.required) return "";
    if (control.name.endsWith("Other")) return "Type which one.";
    return type === "select" ? "Choose an option." : "This field is required.";
  }

  if (control.name === "basedIn" && value !== REGION_YES) {
    return `We are hiring only in ${REGION} for now.`;
  }

  if (type === "email" && !/^[^\s@<>,]+@[^\s@<>,]+\.[a-z]{2,}$/i.test(value)) {
    return "Enter a valid email address, like name@example.com.";
  }

  if (
    control.name === "phone" &&
    !/^(\+91|91|0)?[6-9]\d{9}$/.test(value.replace(/[\s-]/g, ""))
  ) {
    return "Enter a valid 10-digit mobile number, like 98765 43210.";
  }

  if (type === "url") {
    let valid = false;

    try {
      const url = new URL(value);
      valid = /^https?:$/.test(url.protocol) && url.hostname.includes(".");
    } catch {
      valid = false;
    }

    if (!valid) return "Enter a full link that starts with https://";
  }

  return "";
}

/**
 * Builds the request body in the shape /api/careers already receives,
 * so the route and the email setup stay as they are.
 */
function buildBody(form: HTMLFormElement) {
  const body = new FormData(form);

  // Put the typed "Other" text into the list it belongs to.
  Array.from(body.keys())
    .filter((key) => key.endsWith("Other"))
    .forEach((key) => {
      const base = key.slice(0, -"Other".length);
      const text = String(body.get(key)).trim();
      const values = body
        .getAll(base)
        .map((value) => (value === "Other" ? `Other: ${text}` : String(value)));

      body.delete(key);
      body.delete(base);
      values.forEach((value) => body.append(base, value));
    });

  // aiTools used to be one text value, so keep sending one.
  body.set("aiTools", body.getAll("aiTools").join(", "));

  const digits = String(body.get("phone")).replace(/\D/g, "").slice(-10);
  body.set("phone", `+91${digits}`);

  // These inputs were replaced by the "Do you live in Tamil Nadu?" question.
  body.set("country", "India");
  body.set("state", REGION);

  return body;
}

function UploadIcon() {
  return (
    <svg
      className="ap-drop-icon"
      viewBox="0 0 24 24"
      width="28"
      height="28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg
      className="ap-file-icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8zM14 3v5h5M9 13h6M9 17h6" />
    </svg>
  );
}

function ErrorText({ id, text }: { id: string; text?: string }) {
  return text ? (
    <small id={id} className="ap-error">
      {text}
    </small>
  ) : null;
}

function Field({ field, errors }: { field: Question; errors: Errors }) {
  const [other, setOther] = useState(false);
  const id = `f-${field.name}`;
  const hintId = field.hint ? `${id}-hint` : undefined;
  const errorId = `${id}-error`;
  const otherName = `${field.name}Other`;
  const error = errors[field.name];
  const otherError = errors[otherName];

  const label = (
    <>
      {field.label}
      {!field.required && <span className="ap-optional"> (optional)</span>}
    </>
  );

  if (field.type === "checks") {
    return (
      <fieldset
        className="ap-field ap-wide"
        data-need={field.required ? "1" : undefined}
        aria-describedby={error ? errorId : undefined}
      >
        <legend>{label}</legend>
        <div className="ap-checks">
          {field.options?.map((option) => (
            <label key={option}>
              <input
                type="checkbox"
                name={field.name}
                value={option}
                onChange={
                  option === "Other"
                    ? (event) => setOther(event.target.checked)
                    : undefined
                }
              />{" "}
              {option}
            </label>
          ))}
        </div>

        {other && (
          <input
            id={`${id}Other`}
            name={otherName}
            type="text"
            required
            maxLength={200}
            className="ap-other"
            placeholder="Type the others"
            aria-label={`${field.label}: other`}
            aria-invalid={otherError ? true : undefined}
            aria-describedby={otherError ? `${id}Other-error` : undefined}
          />
        )}

        <ErrorText id={errorId} text={error} />
        {other && <ErrorText id={`${id}Other-error`} text={otherError} />}
      </fieldset>
    );
  }

  const shared = {
    id,
    name: field.name,
    required: field.required,
    "aria-invalid": error ? true : undefined,
    "aria-describedby":
      [error && errorId, hintId].filter(Boolean).join(" ") || undefined,
  };

  const wide = field.type === "textarea" || field.label.length > 45;

  return (
    <div className={`ap-field${wide ? " ap-wide" : ""}`}>
      <label htmlFor={id}>{label}</label>

      {field.type === "textarea" ? (
        <textarea {...shared} rows={5} maxLength={3000} />
      ) : field.type === "select" ? (
        <select {...shared} defaultValue="">
          <option value="" disabled>
            Select one
          </option>
          {field.options?.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : (
        <input
          {...shared}
          type={field.type}
          maxLength={300}
          placeholder={field.type === "url" ? "https://" : undefined}
        />
      )}

      <ErrorText id={errorId} text={error} />
      {field.hint && <small id={hintId}>{field.hint}</small>}
    </div>
  );
}

export default function ApplicationForm({
  role,
  questions,
  contactEmail,
}: ApplicationFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [fileError, setFileError] = useState("");
  const [resume, setResume] = useState<{ name: string; size: number } | null>(
    null
  );
  const [dragging, setDragging] = useState(false);
  const resumeRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);

  const lastStep = STEP_LABELS.length - 1;
  const resumeError = fileError || errors.resume;

  function goTo(next: number) {
    setStep(next);
    setError("");
    requestAnimationFrame(() =>
      document.getElementById("apply")?.scrollIntoView()
    );
  }

  function controls(target: number) {
    return Array.from(
      formRef.current?.querySelectorAll<Control>(
        `[data-step="${target}"] :is(input, select, textarea)`
      ) ?? []
    );
  }

  function setFieldError(name: string, message: string) {
    setErrors((current) => {
      if ((current[name] ?? "") === message) return current;

      const next = { ...current };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
  }

  function validateStep(target: number) {
    const found: Errors = {};
    let firstInvalid: Control | undefined;

    for (const control of controls(target)) {
      const message = checkControl(control);

      if (message) {
        found[control.name] = message;
        firstInvalid ??= control;
      }
    }

    formRef.current
      ?.querySelectorAll(`[data-step="${target}"] fieldset[data-need]`)
      .forEach((group) => {
        const boxes = Array.from(
          group.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
        );

        if (boxes.length && !boxes.some((box) => box.checked)) {
          found[boxes[0].name] = "Choose at least one.";
          firstInvalid ??= boxes[0];
        }
      });

    setErrors((current) => {
      const next = { ...current };
      for (const control of controls(target)) delete next[control.name];
      return { ...next, ...found };
    });

    if (firstInvalid) {
      const invalid = firstInvalid;
      setStep(target);
      requestAnimationFrame(() => invalid.focus());
      return false;
    }

    return true;
  }

  function onBlur(event: FormEvent<HTMLFormElement>) {
    const control = event.target as Control;

    // The resume has its own checks in acceptFile.
    if (!control.name || control.name === "company_website") return;
    if (control.type === "file" || !("value" in control)) return;

    if (control.value.trim() || errors[control.name]) {
      setFieldError(control.name, checkControl(control));
    }
  }

  function onChange(event: FormEvent<HTMLFormElement>) {
    const control = event.target as Control;
    if (!control.name || control.type === "file") return;

    if (errors[control.name] || control.type === "checkbox") {
      setFieldError(control.name, checkControl(control));
    }
  }

  function clearFile() {
    if (resumeRef.current) resumeRef.current.value = "";
    setResume(null);
    setFileError("");
    setFieldError("resume", "");
  }

  function acceptFile(file: File | undefined) {
    const input = resumeRef.current;
    if (!input) return;

    if (!file) {
      clearFile();
      return;
    }

    let message = "";

    if (!/\.(pdf|docx?)$/i.test(file.name)) {
      message = "Choose a PDF, DOC or DOCX file.";
    } else if (file.size > MAX_FILE_MB * 1024 * 1024) {
      message = `This file is over ${MAX_FILE_MB} MB. Choose a smaller one.`;
    }

    setFieldError("resume", "");

    if (message) {
      input.value = "";
      setResume(null);
      setFileError(message);
      return;
    }

    setResume({ name: file.name, size: file.size });
    setFileError("");
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);

    const file = event.dataTransfer.files?.[0];
    const input = resumeRef.current;
    if (!file || !input) return;

    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    acceptFile(file);
  }

  async function onContinue() {
    setError("");
    if (status === "sending") return;

    if (step < lastStep) {
      if (validateStep(step)) goTo(step + 1);
      return;
    }

    if (![0, 1, 2].every(validateStep) || !formRef.current) return;

    const body = buildBody(formRef.current);
    setStatus("sending");

    try {
      const response = await fetch("/api/careers", { method: "POST", body });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) throw new Error(result.error);

      setStatus("sent");
    } catch (err) {
      setStatus("idle");
      setError(
        err instanceof Error && err.message
          ? err.message
          : `Your application was not sent. Try again, or email your resume to ${contactEmail}.`
      );
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    const target = event.target as HTMLInputElement;

    if (
      event.key === "Enter" &&
      target.tagName === "INPUT" &&
      target.type !== "checkbox" &&
      target.type !== "file"
    ) {
      event.preventDefault();
      void onContinue();
    }
  }

  if (status === "sent") {
    return (
      <div className="ap-sent" role="status">
        <h3>Application sent</h3>
        <p>
          Thank you. If your work is a match, we will email you about the next
          step.
        </p>
      </div>
    );
  }

  return (
    <form
      className="ap-form"
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        void onContinue();
      }}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      onChange={onChange}
      noValidate
    >
      <input type="hidden" name="role" value={role} />

      {/* Honeypot: real visitors never see or fill this field. */}
      <input
        type="text"
        name="company_website"
        className="ap-trap"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />

      <ol className="ap-progress">
        {STEP_LABELS.map((label, index) => (
          <li
            key={label}
            className={index <= step ? "ap-done" : undefined}
            aria-current={index === step ? "step" : undefined}
          >
            {index + 1}. {label}
          </li>
        ))}
      </ol>

      <div data-step="0" hidden={step !== 0}>
        {SECTIONS.slice(0, 2).map((section) => (
          <section key={section.title}>
            <h3>{section.title}</h3>
            <div className="ap-grid">
              {section.fields.map((field) => (
                <Field key={field.name} field={field} errors={errors} />
              ))}
            </div>
          </section>
        ))}
      </div>

      <div data-step="1" hidden={step !== 1}>
        <section>
          <h3>{SECTIONS[2].title}</h3>
          <div className="ap-grid">
            {SECTIONS[2].fields.map((field) => (
              <Field key={field.name} field={field} errors={errors} />
            ))}
          </div>
        </section>
      </div>

      <div data-step="2" hidden={step !== 2}>
        <section>
          <h3>Your work</h3>
          <p className="ap-linknote">
            Every link you share, such as Google Docs, Google Drive, YouTube or
            a portfolio site, must open for anyone with the link. For Google,
            choose Share, then under General access choose &quot;Anyone with the
            link&quot; as Viewer.
          </p>
          <div className="ap-grid">
            <div className="ap-field ap-field-file ap-wide">
              <span className="ap-label" id="f-resume-label">
                Resume
              </span>

              <input
                ref={resumeRef}
                id="f-resume"
                name="resume"
                type="file"
                accept=".pdf,.doc,.docx"
                required
                className="ap-file-input"
                aria-labelledby="f-resume-label"
                aria-describedby="f-resume-hint"
                aria-invalid={resumeError ? true : undefined}
                onChange={(event) => acceptFile(event.currentTarget.files?.[0])}
              />

              {resume ? (
                <div className="ap-file-card">
                  <FileIcon />
                  <div className="ap-file-meta">
                    <strong title={resume.name}>{resume.name}</strong>
                    <span>{formatSize(resume.size)}</span>
                  </div>
                  <label htmlFor="f-resume" className="ap-file-btn">
                    Replace
                  </label>
                  <button
                    type="button"
                    className="ap-file-btn ap-file-remove"
                    onClick={clearFile}
                    aria-label={`Remove ${resume.name}`}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <label
                  htmlFor="f-resume"
                  className={`ap-drop${dragging ? " ap-drop-active" : ""}${
                    resumeError ? " ap-drop-error" : ""
                  }`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                >
                  <UploadIcon />
                  <span className="ap-drop-title">
                    Click to upload your resume
                  </span>
                  <span className="ap-drop-sub">or drag and drop it here</span>
                  <span className="ap-file-btn ap-file-pick">Choose file</span>
                </label>
              )}

              <small
                id="f-resume-hint"
                className={resumeError ? "ap-error" : undefined}
                role={resumeError ? "alert" : undefined}
              >
                {resumeError || `PDF, DOC or DOCX, up to ${MAX_FILE_MB} MB.`}
              </small>
            </div>

            {questions.map((field) => (
              <Field key={field.name} field={field} errors={errors} />
            ))}

            {CLOSING_QUESTIONS.map((field) => (
              <Field key={field.name} field={field} errors={errors} />
            ))}
          </div>
        </section>

        <label className="ap-consent">
          <input
            type="checkbox"
            name="linksOpen"
            value="yes"
            required
            aria-invalid={errors.linksOpen ? true : undefined}
            aria-describedby="f-linksOpen-error"
          />
          <span>
            I have checked that every link in this application opens for anyone
            with the link, without asking for access.
          </span>
        </label>
        <ErrorText id="f-linksOpen-error" text={errors.linksOpen} />

        <label className="ap-consent">
          <input
            type="checkbox"
            name="consent"
            value="yes"
            required
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby="f-consent-error"
          />
          <span>
            I agree that AlloyPress may store and use these details to assess my
            application, as described in the{" "}
            <a href="/privacy-policy" target="_blank" rel="noreferrer">
              privacy policy
            </a>
            .
          </span>
        </label>
        <ErrorText id="f-consent-error" text={errors.consent} />
      </div>

      {error && (
        <p className="ap-error" role="alert">
          {error}
        </p>
      )}

      <div className="ap-actions">
        {step > 0 && (
          <button
            className="ap-button ap-quiet"
            type="button"
            onClick={() => goTo(step - 1)}
          >
            Back
          </button>
        )}

        <button
          className="ap-button"
          type="button"
          onClick={() => void onContinue()}
          disabled={status === "sending"}
        >
          {step < lastStep
            ? "Continue"
            : status === "sending"
              ? "Sending application…"
              : "Send application"}
        </button>
      </div>
    </form>
  );
}