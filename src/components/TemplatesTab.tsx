import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { TEMPLATE_VARIABLES } from '../lib/defaults';
import { renderTemplate } from '../lib/linkedin';
import type {
  MessageTemplate,
  SenderProfile,
  TemplateChannel,
} from '../lib/types';

interface TemplatesTabProps {
  templates: MessageTemplate[];
  sender: SenderProfile;
  defaultLocation: string;
  isWebApp?: boolean;
  onSaveTemplates: (next: MessageTemplate[]) => void;
  onNotify: (msg: string) => void;
}

const CHANNEL_LABELS: Record<TemplateChannel, string> = {
  connection: 'Connection',
  recruiter_dm: 'Recruiter DM',
  hiring_manager: 'Hiring Mgr',
  followup: 'Follow-up',
  submission: 'Submission',
  application: 'Job Apply',
};

const CHANNEL_COLORS: Record<TemplateChannel, string> = {
  connection: 'bg-blue-50 text-blue-700 border-blue-200',
  recruiter_dm: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  hiring_manager: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  followup: 'bg-amber-50 text-amber-700 border-amber-200',
  submission: 'bg-purple-50 text-purple-700 border-purple-200',
  application: 'bg-cyan-50 text-cyan-700 border-cyan-200',
};

export function TemplatesTab({
  templates,
  sender,
  defaultLocation,
  isWebApp = false,
  onSaveTemplates,
  onNotify,
}: TemplatesTabProps) {
  const [selectedId, setSelectedId] = useState<string>(templates[0]?.id ?? '');
  const [recipientName, setRecipientName] = useState('');
  const [recipientCompany, setRecipientCompany] = useState('');
  const [targetRole, setTargetRole] = useState('Java Spring Boot Developer');
  const [copiedPart, setCopiedPart] = useState<'subject' | 'body' | null>(null);
  const [editing, setEditing] = useState<MessageTemplate | null>(null);
  const [isNew, setIsNew] = useState(false);

  useEffect(() => {
    if (!templates.some((t) => t.id === selectedId) && templates[0]) {
      setSelectedId(templates[0].id);
    }
  }, [templates, selectedId]);

  const selected = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? templates[0] ?? null,
    [templates, selectedId],
  );

  const rendered = useMemo(() => {
    if (!selected) return { subject: '', body: '' };
    return renderTemplate(selected, {
      recipientName,
      recipientCompany,
      sender,
      targetRole,
      locationFallback: defaultLocation,
    });
  }, [selected, recipientName, recipientCompany, sender, targetRole, defaultLocation]);

  const copyText = async (text: string, part: 'subject' | 'body') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPart(part);
      onNotify(part === 'subject' ? 'Subject copied!' : 'Template message copied!');
      setTimeout(() => setCopiedPart(null), 1500);
    } catch {
      onNotify('Clipboard access blocked in this context.');
    }
  };

  const startCreate = () => {
    setIsNew(true);
    setEditing({
      id: `tpl-${Date.now()}`,
      name: '',
      channel: 'recruiter_dm',
      subject: '',
      body: 'Hi {{firstName}},\n\nI noticed your work at {{company}} and wanted to reach out regarding a {{role}} opportunity.\n\nBest,\n{{senderName}}',
      isCustom: true,
    });
  };

  const startEdit = (tpl: MessageTemplate) => {
    setIsNew(false);
    setEditing({ ...tpl });
  };

  const saveEdit = () => {
    if (!editing || !editing.name.trim() || !editing.body.trim()) return;
    const clean: MessageTemplate = {
      ...editing,
      name: editing.name.trim(),
      subject: editing.subject?.trim() || undefined,
      body: editing.body,
    };
    const next = isNew
      ? [clean, ...templates]
      : templates.map((t) => (t.id === clean.id ? clean : t));
    onSaveTemplates(next);
    setSelectedId(clean.id);
    setEditing(null);
    onNotify(isNew ? 'Template created' : 'Template updated');
  };

  const deleteTemplate = (id: string) => {
    const next = templates.filter((t) => t.id !== id);
    onSaveTemplates(next);
    onNotify('Template deleted');
  };

  const insertVar = (key: string) => {
    if (!editing) return;
    setEditing({ ...editing, body: `${editing.body}{{${key}}}` });
  };

  if (editing) {
    return (
      <div className="p-3">
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-[13.5px] font-bold text-slate-800">
              {isNew ? 'New Template' : 'Edit Template'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Close template editor"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="rs-tpl-name"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Template Name
              </label>
              <input
                id="rs-tpl-name"
                name="templateName"
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. C2C Recruiter Follow-up"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#1d5fd6]"
              />
            </div>

            <div>
              <label
                htmlFor="rs-tpl-channel"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Category
              </label>
              <select
                id="rs-tpl-channel"
                name="templateChannel"
                value={editing.channel}
                onChange={(e) =>
                  setEditing({ ...editing, channel: e.target.value as TemplateChannel })
                }
                className="rs-select w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#1d5fd6]"
              >
                {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="rs-tpl-subject"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Subject (optional — for InMail / email)
              </label>
              <input
                id="rs-tpl-subject"
                name="templateSubject"
                type="text"
                value={editing.subject ?? ''}
                onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
                placeholder="e.g. {{role}} opportunity at {{company}}"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#1d5fd6]"
              />
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                Insert Variable
              </span>
              <div className="flex flex-wrap gap-1">
                {TEMPLATE_VARIABLES.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => insertVar(v.key)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600 hover:border-[#1d5fd6] hover:bg-blue-50 hover:text-[#1d5fd6]"
                  >
                    + {`{{${v.key}}}`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="rs-tpl-body"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Message Body
              </label>
              <textarea
                id="rs-tpl-body"
                name="templateBody"
                rows={7}
                value={editing.body}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-[12.5px] leading-relaxed outline-none focus:border-[#1d5fd6]"
              />
              {editing.channel === 'connection' && (
                <p
                  className={`mt-1 text-right text-[10.5px] ${
                    editing.body.length > 300 ? 'text-amber-600 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {editing.body.length} / 300 raw chars (LinkedIn connection note limit)
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-[12px] font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveEdit}
              disabled={!editing.name.trim() || !editing.body.trim()}
              className="rounded-lg bg-[#1d5fd6] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#174db0] disabled:opacity-50"
            >
              Save Template
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isWebApp
          ? 'grid items-start gap-4 p-4 md:grid-cols-[minmax(0,360px)_1fr] md:p-5'
          : 'space-y-3 p-3'
      }
    >
      {/* Top context strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1d5fd6]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Outreach Templates</span>
          </div>
          <button
            type="button"
            onClick={startCreate}
            className="flex items-center gap-1 rounded-md bg-[#1d5fd6] px-2.5 py-1 text-[11.5px] font-semibold text-white transition hover:bg-[#174db0]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        {/* Quick personalization fields */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="rs-recipient-name"
              className="mb-1 block text-[10.5px] font-semibold uppercase tracking-wide text-slate-400"
            >
              Recipient Name
            </label>
            <input
              id="rs-recipient-name"
              name="recipientName"
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="e.g. Alex"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] text-slate-800 outline-none focus:border-[#1d5fd6] focus:bg-white"
            />
          </div>
          <div>
            <label
              htmlFor="rs-recipient-company"
              className="mb-1 block text-[10.5px] font-semibold uppercase tracking-wide text-slate-400"
            >
              Company
            </label>
            <input
              id="rs-recipient-company"
              name="recipientCompany"
              type="text"
              value={recipientCompany}
              onChange={(e) => setRecipientCompany(e.target.value)}
              placeholder="e.g. Acme Corp"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] text-slate-800 outline-none focus:border-[#1d5fd6] focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="rs-target-role"
            className="mb-1 block text-[10.5px] font-semibold uppercase tracking-wide text-slate-400"
          >
            Target Role ({`{{role}}`})
          </label>
          <input
            id="rs-target-role"
            name="targetRole"
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g. Java Spring Boot Developer"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] text-slate-800 outline-none focus:border-[#1d5fd6] focus:bg-white"
          />
        </div>

        {/* Template list chips */}
        <div className="flex flex-wrap gap-1.5">
          {templates.map((tpl) => {
            const active = tpl.id === selected?.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setSelectedId(tpl.id)}
                className={`rounded-lg border px-2.5 py-1 text-left text-[11px] font-semibold transition ${
                  active
                    ? 'border-[#1d5fd6] bg-[#1d5fd6] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tpl.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preview card */}
      {selected && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-bold text-slate-800">{selected.name}</h3>
              <span
                className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${CHANNEL_COLORS[selected.channel]}`}
              >
                {CHANNEL_LABELS[selected.channel]}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => startEdit(selected)}
                title="Edit template"
                aria-label={`Edit template ${selected.name}`}
                className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => deleteTemplate(selected.id)}
                title="Delete template"
                aria-label={`Delete template ${selected.name}`}
                className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {rendered.subject && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Subject
                </span>
                <button
                  type="button"
                  onClick={() => copyText(rendered.subject, 'subject')}
                  className="flex items-center gap-1 text-[10.5px] font-semibold text-[#1d5fd6] hover:underline"
                >
                  {copiedPart === 'subject' ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedPart === 'subject' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-[12px] font-medium text-slate-800">{rendered.subject}</p>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
            <pre className="whitespace-pre-wrap break-words font-sans text-[12px] leading-relaxed text-slate-700">
              {rendered.body}
            </pre>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <span
              className={`text-[11px] font-medium ${
                selected.channel === 'connection' && rendered.body.length > 300
                  ? 'text-amber-600'
                  : 'text-slate-400'
              }`}
            >
              {rendered.body.length} chars
              {selected.channel === 'connection' ? ' / 300 max' : ''}
            </span>
            <button
              type="button"
              onClick={() => copyText(rendered.body, 'body')}
              className="flex items-center gap-1.5 rounded-lg bg-[#1d5fd6] px-3.5 py-2 text-[12px] font-semibold text-white transition hover:bg-[#174db0]"
            >
              {copiedPart === 'body' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedPart === 'body' ? 'Copied!' : 'Copy Message'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
