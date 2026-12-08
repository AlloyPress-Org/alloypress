"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";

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

const MAX_FILE_MB = 4;
const STEP_LABELS = ["About you", "Experience", "Your work"];

const SECTIONS: Section[] = [
  {
    title: "About you",
    fields: [
      { name: "fullName", label: "Full name", type: "text", required: true },
      { name: "email", label: "Email", type: "email", required: true },
      {
        name: "phone",
        label: "Phone or WhatsApp number",
        type: "tel",
        required: true,
        hint: "With country code.",
      },
      { name: "country", label: "Country", type: "text", required: true },
      { name: "state", label: "State or region", type: "text", required: true },
      { name: "city", label: "City", type: "text", required: true },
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
        type: "text",
        required: true,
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

function Field({ field }: { field: Question }) {
  const id = `f-${field.name}`;
  const hintId = field.hint ? `${id}-hint` : undefined;

  const label = (
    <>
      {field.label}
      {!field.required && <span className="ap-optional"> (optional)</span>}
    </>
  );

  if (field.type === "checks") {
    return (
      <fieldset className="ap-field ap-wide">
        <legend>{label}</legend>
        <div className="ap-checks">
          {field.options?.map((option) => (
            <label key={option}>
              <input type="checkbox" name={field.name} value={option} />{" "}
              {option}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  const shared = {
    id,
    name: field.name,
    required: field.required,
    "aria-describedby": hintId,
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
  const [fileError, setFileError] = useState("");
  const [resume, setResume] = useState<{ name: string; size: number } | null>(
    null
  );
  const [dragging, setDragging] = useState(false);
  const resumeRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);

  const lastStep = STEP_LABELS.length - 1;

  function goTo(next: number) {
    setStep(next);
    setError("");
    requestAnimationFrame(() =>
      document.getElementById("apply")?.scrollIntoView()
    );
  }

  function validateStep(target: number) {
    const fields = formRef.current?.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >(`[data-step="${target}"] :is(input, select, textarea)`);

    const invalid = Array.from(fields ?? []).find((el) => !el.checkValidity());

    if (invalid) {
      setStep(target);
      requestAnimationFrame(() => invalid.reportValidity());
      return false;
    }

    return true;
  }

  function clearFile() {
    if (resumeRef.current) resumeRef.current.value = "";
    setResume(null);
    setFileError("");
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

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (step < lastStep) {
      if (validateStep(step)) goTo(step + 1);
      return;
    }

    if (![0, 1, 2].every(validateStep)) return;

    const body = new FormData(event.currentTarget);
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
    <form className="ap-form" ref={formRef} onSubmit={onSubmit} noValidate>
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
                <Field key={field.name} field={field} />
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
              <Field key={field.name} field={field} />
            ))}
          </div>
        </section>
      </div>

      <div data-step="2" hidden={step !== 2}>
        <section>
          <h3>Your work</h3>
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
                    fileError ? " ap-drop-error" : ""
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
                className={fileError ? "ap-error" : undefined}
                role={fileError ? "alert" : undefined}
              >
                {fileError || `PDF, DOC or DOCX, up to ${MAX_FILE_MB} MB.`}
              </small>
            </div>

            {questions.map((field) => (
              <Field key={field.name} field={field} />
            ))}

            {CLOSING_QUESTIONS.map((field) => (
              <Field key={field.name} field={field} />
            ))}
          </div>
        </section>

        <label className="ap-consent">
          <input type="checkbox" name="consent" value="yes" required />
          <span>
            I agree that AlloyPress may store and use these details to assess my
            application, as described in the{" "}
            <a href="/privacy-policy" target="_blank" rel="noreferrer">
              privacy policy
            </a>
            .
          </span>
        </label>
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
          type="submit"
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