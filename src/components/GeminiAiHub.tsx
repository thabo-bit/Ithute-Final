import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
  BookOpen,
  Copy,
  Check,
  Trash2,
  Loader2,
  Lightbulb,
  ArrowUpRight,
  User,
  GraduationCap,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  AiReport,
  AttendanceRecord,
  DirectoryMember,
  LessonProgress,
  ModerationConfig,
  Subject,
  Submission,
  UserProfile,
} from '../types/lms';
import { authFetch } from '../lib/apiSession';
import { parseApiJson } from '../lib/apiClient';
import { getPhaseForGrade } from '../data/capsCurriculum';

type TutorMode = 'explain' | 'practice' | 'review_mistake';

interface TutorSection {
  heading: string;
  body: string;
  points: string[];
}

interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  title?: string;
  sections?: TutorSection[];
  keyTakeaway?: string;
  followUpQuestions?: string[];
  subjectName?: string;
  mode?: TutorMode;
}

interface TutorApiResponse {
  error?: string;
  reply?: string;
  title?: string;
  sections?: Array<{ heading?: string; body?: string; points?: string[] }>;
  keyTakeaway?: string;
  followUpQuestions?: string[];
}

interface GeminiAiHubProps {
  profile: UserProfile;
  subjects: Subject[];
  directory: DirectoryMember[];
  submissions: Submission[];
  attendance: AttendanceRecord[];
  lessonProgress: LessonProgress[];
  aiReports: AiReport[];
  moderationConfig: ModerationConfig | null;
  onSaveAiReport: (report: Omit<AiReport, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onApproveAiReport: (reportId: string, approved: boolean) => Promise<void>;
  onUpdateConfig: (partial: Partial<ModerationConfig>) => Promise<void>;
}

const TUTOR_MODES: Array<{ id: TutorMode; label: string; hint: string }> = [
  { id: 'explain', label: 'Explain concept', hint: 'Step-by-step CAPS explanation with examples' },
  { id: 'practice', label: 'Practice questions', hint: 'Short exam-style questions with guiding hints' },
  { id: 'review_mistake', label: 'Explain mistake', hint: 'Spot where an answer went wrong and how to fix it' },
];

function stripLooseMarkdown(raw: string): string {
  return raw
    .replace(/^#{1,6}\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*•]\s+/, '')
    .trim();
}

function renderInlineFormatting(text: string, keyPrefix: string): React.ReactNode[] {
  const cleaned = text.replace(/^#{1,6}\s+/, '');
  const tokenRegex = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*)/g;
  const parts = cleaned.split(tokenRegex);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-[#26334A]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-[#26334A]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#2457A6] font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} className="italic text-[#26334A]">
          {part.slice(1, -1)}
        </em>
      );
    }
    // Clean any stray unmatched bold markers so raw asterisks never show
    return <React.Fragment key={key}>{part.replace(/\*\*/g, '')}</React.Fragment>;
  });
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function FormattedAiText({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const nodes: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      if (!trimmed) {
        i += 1;
        continue;
      }

      // Fenced code block
      if (trimmed.startsWith('```')) {
        const codeLines: string[] = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1;
        nodes.push(
          <pre
            key={`code-${i}`}
            className="bg-[#1E293B] text-slate-100 rounded-xl px-4 py-3 text-xs font-mono overflow-x-auto leading-relaxed"
          >
            <code>{codeLines.join('\n')}</code>
          </pre>
        );
        continue;
      }

      // Horizontal rule (---, ***, ___)
      if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        nodes.push(<hr key={`hr-${i}`} className="border-slate-200/80 my-3" />);
        i += 1;
        continue;
      }

      // Headings (#, ##, ###, ####)
      const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const content = headingMatch[2].replace(/#+$/, '').trim();
        const stepMatch = content.match(/^(Step\s+\d+)\s*[:.-]\s*(.*)$/i);
        if (stepMatch) {
          nodes.push(
            <div key={`h-${i}`} className="pt-2 first:pt-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
                {stepMatch[1]}
              </p>
              <h4 className="font-display font-semibold text-[15px] text-[#26334A] leading-snug mt-0.5 break-words">
                {renderInlineFormatting(stepMatch[2], `ht-${i}`)}
              </h4>
            </div>
          );
        } else {
          nodes.push(
            <h4
              key={`h-${i}`}
              className={`font-display font-semibold text-[#26334A] leading-snug break-words pt-2 first:pt-0 ${
                level <= 2 ? 'text-base' : 'text-[15px]'
              }`}
            >
              {renderInlineFormatting(content, `ht-${i}`)}
            </h4>
          );
        }
        i += 1;
        continue;
      }

      // Markdown table
      if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const headers = splitTableRow(trimmed);
        i += 2;
        const bodyRows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim().length > 0) {
          bodyRows.push(splitTableRow(lines[i]));
          i += 1;
        }
        nodes.push(
          <div key={`tbl-${i}`} className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[#F6F8FC] text-[#26334A]">
                <tr>
                  {headers.map((h, hi) => (
                    <th key={hi} className="px-3 py-2 font-semibold border-b border-slate-200">
                      {renderInlineFormatting(h, `th-${i}-${hi}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {bodyRows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2 text-slate-700 align-top">
                        {renderInlineFormatting(cell, `td-${i}-${ri}-${ci}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Blockquote (no thick left border — subtle surface panel)
      if (trimmed.startsWith('>')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i += 1;
        }
        nodes.push(
          <div
            key={`q-${i}`}
            className="rounded-xl bg-[#E8F7F5]/65 border border-[#25A89A]/20 px-4 py-3 text-sm text-[#26334A] leading-relaxed break-words"
          >
            {quoteLines.map((ql, qi) => (
              <p key={qi}>{renderInlineFormatting(ql, `ql-${i}-${qi}`)}</p>
            ))}
          </div>
        );
        continue;
      }

      // Unordered list (*, -, •)
      if (/^[-*•]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
          i += 1;
        }
        nodes.push(
          <ul key={`ul-${i}`} className="space-y-2 pl-0.5">
            {items.map((item, li) => (
              <li key={li} className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed min-w-0">
                <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#25A89A] shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{renderInlineFormatting(item, `li-${i}-${li}`)}</span>
              </li>
            ))}
          </ul>
        );
        continue;
      }

      // Ordered list (1., 2., ...)
      if (/^\d+[.)]\s+/.test(trimmed)) {
        const items: Array<{ num: string; text: string }> = [];
        while (i < lines.length) {
          const m = lines[i].trim().match(/^(\d+)[.)]\s+(.*)$/);
          if (!m) break;
          items.push({ num: m[1], text: m[2] });
          i += 1;
        }
        nodes.push(
          <ol key={`ol-${i}`} className="space-y-2.5">
            {items.map((item, li) => (
              <li key={li} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed min-w-0">
                <span className="mt-0.5 h-6 w-6 rounded-full bg-[#EBF2FC] text-[#2457A6] text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums">
                  {item.num}
                </span>
                <span className="min-w-0 break-words pt-0.5">
                  {renderInlineFormatting(item.text, `ol-${i}-${li}`)}
                </span>
              </li>
            ))}
          </ol>
        );
        continue;
      }

      // Plain paragraph — keep short consecutive lines together
      const paraLines: string[] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        if (
          !t ||
          t.startsWith('```') ||
          /^(?:-{3,}|\*{3,}|_{3,})$/.test(t) ||
          /^#{1,6}\s+/.test(t) ||
          t.startsWith('>') ||
          /^[-*•]\s+/.test(t) ||
          /^\d+[.)]\s+/.test(t)
        ) {
          break;
        }
        paraLines.push(t);
        i += 1;
      }
      nodes.push(
        <p key={`p-${i}`} className="text-sm text-slate-700 leading-relaxed break-words">
          {renderInlineFormatting(paraLines.join(' '), `pt-${i}`)}
        </p>
      );
    }

    return nodes;
  }, [text]);

  return <div className="space-y-3 min-w-0">{blocks}</div>;
}

function getStarterQuestions(subjectName: string, mode: TutorMode): string[] {
  const lower = subjectName.toLowerCase();

  if (mode === 'practice') {
    if (lower.includes('account')) {
      return [
        'Give me 2 debit and credit practice transactions for the General Ledger',
        'Test me on classifying Assets, Liabilities, Income, and Expenses',
        'Create a short Trial Balance check exercise',
        'Ask me 2 questions on source documents and journals',
      ];
    }
    if (lower.includes('math')) {
      return [
        'Give me 2 quadratic factorisation questions with hints',
        'Test me on solving linear equations step by step',
        'Give me a short exam-style word problem with ratios',
        'Ask me 2 questions on gradients and straight-line graphs',
      ];
    }
    if (lower.includes('physic') || lower.includes('science')) {
      return [
        'Give me 2 practice problems using Newton’s Second Law',
        'Test me on calculating speed, distance, and acceleration',
        'Give me a quick stoichiometry mole calculation question',
        'Ask me 2 circuit diagram resistance questions',
      ];
    }
    return [
      `Give me 2 short CAPS practice questions in ${subjectName}`,
      `Create a quick revision quiz on key ${subjectName} definitions`,
      `Give me an exam-style ${subjectName} question with a hint`,
      `Help me check my understanding of this week's ${subjectName} topic`,
    ];
  }

  if (mode === 'review_mistake') {
    if (lower.includes('account')) {
      return [
        'Why does my Trial Balance never equal on both sides?',
        'I keep confusing Debit and Credit for Owner’s Equity and Drawings',
        'How do I tell whether a transaction goes in the CRJ or CPJ?',
        'Why is Cost of Sales recorded twice in the ledger?',
      ];
    }
    if (lower.includes('math')) {
      return [
        'Why do I lose marks on negative signs when expanding brackets?',
        'I solved 2x + 4 = 10 and got 7 — where did I go wrong?',
        'Why does my factorised answer not multiply back to the original?',
        'How do I avoid rounding mistakes in exam calculations?',
      ];
    }
    return [
      `What common exam mistakes do learners lose marks for in ${subjectName}?`,
      `Help me understand how to structure full-mark answers in ${subjectName}`,
      `How can I double-check my work before submitting in ${subjectName}?`,
      `Walk me through correcting a typical mistake in ${subjectName}`,
    ];
  }

  // explain mode
  if (lower.includes('account')) {
    return [
      'Explain the Golden Rules of Debit and Credit simply',
      'Walk me through the full CAPS Accounting Cycle step by step',
      'What is the difference between the Income Statement and Balance Sheet?',
      'Explain Assets, Liabilities, and Owner’s Equity with everyday examples',
    ];
  }
  if (lower.includes('math')) {
    return [
      'Walk me through how to factorise x² - 7x + 12 step by step',
      'Explain how to find the equation of a straight line y = mx + c',
      'Show me an easy way to remember trigonometric ratios',
      'Explain how compound interest differs from simple interest',
    ];
  }
  if (lower.includes('physic')) {
    return [
      'Explain Newton’s three laws of motion with real-life examples',
      'How do series and parallel circuits affect current and voltage?',
      'Walk me through how to balance a chemical equation easily',
      'Explain the difference between speed, velocity, and acceleration',
    ];
  }
  if (lower.includes('life')) {
    return [
      'Explain photosynthesis and cellular respiration simply',
      'Walk me through the stages of mitosis step by step',
      'How does the human circulatory system transport oxygen?',
      'Explain the difference between DNA and RNA',
    ];
  }
  return [
    `Explain the core concepts I need to master in ${subjectName}`,
    `Break down the most important ${subjectName} exam topics step by step`,
    `Give me a clear summary and example for ${subjectName}`,
    `How should I revise effectively for my next ${subjectName} test?`,
  ];
}

function buildFallbackFollowUps(subjectName: string, mode: TutorMode, question: string): string[] {
  const lower = `${subjectName} ${question}`.toLowerCase();
  if (mode === 'practice') {
    return [
      'Show me the worked solutions with step-by-step marks',
      'Give me 2 slightly harder exam-style questions',
      `What common mistake should I watch out for in ${subjectName}?`,
    ];
  }
  if (lower.includes('debit') || lower.includes('credit') || lower.includes('ledger') || lower.includes('account')) {
    return [
      'Give me 2 practice transactions to test Debit vs Credit',
      'Show a short worked General Ledger example',
      'Explain how to check if my Trial Balance agrees',
    ];
  }
  if (lower.includes('factor') || lower.includes('equation') || lower.includes('math')) {
    return [
      'Give me 2 similar practice problems to try myself',
      'Show a common sign mistake to avoid on this topic',
      'How is this topic usually asked in a CAPS exam paper?',
    ];
  }
  return [
    'Give me 2 practice questions on this topic with hints',
    'Show me a real exam-style worked example',
    'Explain this idea in simpler, everyday language',
  ];
}

function extractFollowUpsFromText(raw: string): { body: string; suggestions: string[] } {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const markerIdx = lines.findIndex((line) =>
    /^(?:#{1,6}\s*|\*\*)?(?:suggested\s+)?follow[- ]?up\s+questions|try asking next|questions to explore next/i.test(
      line.trim()
    )
  );
  if (markerIdx === -1) {
    return { body: raw, suggestions: [] };
  }
  const suggestions = lines
    .slice(markerIdx + 1)
    .map((l) => stripLooseMarkdown(l.replace(/^\d+[.)]\s+/, '')))
    .filter((l) => l.length >= 10 && l.length <= 160)
    .slice(0, 4);

  if (suggestions.length === 0) {
    return { body: raw, suggestions: [] };
  }
  return {
    body: lines.slice(0, markerIdx).join('\n').trim(),
    suggestions,
  };
}

function getStatusTone(label: AiReport['statusLabel']): { classes: string; icon: React.ReactNode } {
  if (label === 'Performing well') {
    return {
      classes: 'text-emerald-700',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    };
  }
  if (label === 'Improving') {
    return {
      classes: 'text-[#0F766E]',
      icon: <TrendingUp className="w-3.5 h-3.5 shrink-0" />,
    };
  }
  if (label === 'At risk of falling behind' || label === 'Requires teacher attention') {
    return {
      classes: 'text-amber-700',
      icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
    };
  }
  return {
    classes: 'text-[#2457A6]',
    icon: <BookOpen className="w-3.5 h-3.5 shrink-0" />,
  };
}

function formatCategoryLabel(category: string): string {
  const c = (category || '').toLowerCase();
  if (c === 'achievement') return 'Achievement';
  if (c === 'support') return 'Needs support';
  if (c === 'attendance') return 'Attendance';
  if (c === 'marking') return 'Marking';
  return category || 'Insight';
}

export function GeminiAiHub(props: GeminiAiHubProps) {
  const {
    profile,
    subjects,
    directory,
    submissions,
    attendance,
    lessonProgress,
    aiReports,
    moderationConfig,
    onSaveAiReport,
    onApproveAiReport,
    onUpdateConfig,
  } = props;

  const role = profile.role;
  const isStaff = role === 'admin' || role === 'teacher';
  const learners = useMemo(() => directory.filter((d) => d.role === 'learner'), [directory]);

  const tutorSubjects = useMemo(() => {
    const active = subjects.filter((s) => s.status !== 'inactive');
    if (role !== 'learner') return active;
    const regIds = new Set<string>(profile.subjectIds ?? []);
    if (profile.homeLanguageId) regIds.add(profile.homeLanguageId);
    if (regIds.size > 0) {
      const matched = active.filter((s) => regIds.has(s.id));
      if (matched.length > 0) return matched;
    }
    if (profile.grade) {
      const byGrade = active.filter((s) => s.grades.includes(profile.grade!));
      if (byGrade.length > 0) return byGrade;
    }
    return active;
  }, [subjects, role, profile.subjectIds, profile.homeLanguageId, profile.grade]);

  const [selectedLearnerId, setSelectedLearnerId] = useState(learners[0]?.id || 'learner-thulani');
  const [selectedSubjectId, setSelectedSubjectId] = useState(subjects[0]?.id || 'subj-math');
  const [analyzing, setAnalyzing] = useState(false);
  const [cohortAnalyzing, setCohortAnalyzing] = useState(false);
  const [cohortResult, setCohortResult] = useState<{
    headline: string;
    insights: Array<{ title: string; detail: string; category: string }>;
    suggestedActions: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Learner & Teacher AI Study Assistant
  const [tutorSubject, setTutorSubject] = useState(tutorSubjects[0]?.id || subjects[0]?.id || 'subj-math');
  const [tutorMode, setTutorMode] = useState<TutorMode>('explain');
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [tutorHistory, setTutorHistory] = useState<TutorMessage[]>([]);
  const [tutorLoading, setTutorLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const aiEnabledGlobally = moderationConfig?.allowAiAnalysis ?? true;

  const activeTutorSubject = useMemo(
    () => tutorSubjects.find((s) => s.id === tutorSubject) ?? subjects.find((s) => s.id === tutorSubject),
    [tutorSubjects, subjects, tutorSubject]
  );
  const activeTutorSubjectName = activeTutorSubject?.name || 'Mathematics';

  const starterQuestions = useMemo(
    () => getStarterQuestions(activeTutorSubjectName, tutorMode),
    [activeTutorSubjectName, tutorMode]
  );

  useEffect(() => {
    if (tutorHistory.length > 0 || tutorLoading) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [tutorHistory, tutorLoading]);

  const copyReply = async (msg: TutorMessage) => {
    const plainSections = (msg.sections ?? [])
      .map((s) => {
        const lines = [s.heading, s.body, ...s.points.map((p) => `- ${p}`)].filter(Boolean);
        return lines.join('\n');
      })
      .join('\n\n');
    const content = [msg.title, plainSections || msg.text, msg.keyTakeaway ? `Key takeaway: ${msg.keyTakeaway}` : '']
      .filter(Boolean)
      .join('\n\n')
      .trim();

    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 2000);
    } catch {
      // Clipboard may be blocked in sandboxed preview environments
    }
  };

  const runIndividualAnalysis = async () => {
    setError(null);
    setAnalyzing(true);
    try {
      const learner = learners.find((l) => l.id === selectedLearnerId) ?? {
        id: selectedLearnerId,
        fullName: 'Selected Learner',
        grade: 'Grade 11',
        schoolPhase: 'FET' as const,
        subjectIds: [],
        parentIds: [],
      };
      const subj = subjects.find((s) => s.id === selectedSubjectId);
      const learnerGrade = learner.grade || 'Grade 11';
      const schoolPhase = learner.schoolPhase || getPhaseForGrade(learnerGrade);
      const curriculumTopics = subj?.topicsByGrade?.[learnerGrade] ?? subj?.learningAreas ?? [];
      const registeredSubjects = (learner.subjectIds ?? [])
        .map((id) => subjects.find((s) => s.id === id)?.name)
        .filter((n): n is string => Boolean(n));

      const learnerSubs = submissions.filter(
        (s) =>
          (s.learnerUid === learner.id || s.learnerName === learner.fullName) &&
          s.subjectId === (subj?.id ?? selectedSubjectId)
      );
      const learnerAtt = attendance.filter((a) => a.learnerUid === learner.id);
      const presentCount = learnerAtt.filter((a) => a.status === 'present').length;
      const attRate = learnerAtt.length > 0 ? Math.round((presentCount / learnerAtt.length) * 100) : 100;
      const subjProgress = lessonProgress.filter((p) => p.subjectId === (subj?.id ?? selectedSubjectId));
      const completedCount = subjProgress.filter((p) => p.completed).length;

      const resp = await authFetch('/api/gemini/analyze-performance', {
        method: 'POST',
        body: JSON.stringify({
          learnerName: learner.fullName,
          grade: learnerGrade,
          schoolPhase,
          subjectName: subj?.name ?? 'Mathematics',
          registeredSubjects,
          curriculumTopics,
          learningProgress: {
            completedLessons: completedCount,
            totalLessons: Math.max(subjProgress.length, completedCount),
          },
          metrics: {
            assessmentScores: learnerSubs.map((s) => ({
              title: s.assessmentTitle || 'Assessment',
              score: s.finalScore ?? s.autoScore ?? 0,
              total: s.totalMarks,
              percentage: s.percentage ?? 0,
            })),
            lessonCompletionRate: completedCount * 20,
            attendanceRate: attRate,
            pendingAssessments: Math.max(0, 2 - learnerSubs.length),
          },
        }),
      });
      const data = await parseApiJson<{
        error?: string;
        statusLabel?: AiReport['statusLabel'];
        teacherSummary?: string;
        recommendations?: string[];
      }>(resp, 'AI analysis failed.');
      if (!resp.ok) throw new Error(data.error || 'AI analysis failed.');

      const validLabels: AiReport['statusLabel'][] = [
        'Needs additional support',
        'Improving',
        'Performing well',
        'Requires teacher attention',
        'At risk of falling behind',
      ];
      const statusLabel: AiReport['statusLabel'] =
        data.statusLabel && validLabels.includes(data.statusLabel)
          ? data.statusLabel
          : 'Needs additional support';

      const autoApprove =
        role === 'admin' && !(moderationConfig?.requireAdminApprovalForParentAi ?? true);

      await onSaveAiReport({
        targetType: 'learner',
        targetUid: learner.id,
        targetName: learner.fullName,
        parentUids: learner.parentIds || [],
        subjectId: subj?.id ?? selectedSubjectId,
        statusLabel,
        summary: data.teacherSummary ?? '',
        recommendations: data.recommendations || [],
        approvedForParent: autoApprove,
        generatedByUid: profile.uid,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run Gemini analysis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const runCohortAnalysis = async () => {
    setError(null);
    setCohortAnalyzing(true);
    try {
      const cohortSummary = {
        totalLearners: learners.length,
        totalSubmissions: submissions.length,
        subjectAverages: subjects.map((subj) => {
          const subs = submissions.filter((s) => s.subjectId === subj.id);
          const avg =
            subs.length > 0
              ? Math.round(subs.reduce((a, s) => a + (s.percentage ?? 0), 0) / subs.length)
              : null;
          return { subject: subj.name, averagePercent: avg, submissionsCount: subs.length };
        }),
        learnersUnder50Percent: submissions
          .filter((s) => (s.percentage ?? 100) < 50)
          .map((s) => ({ learner: s.learnerName, subjectId: s.subjectId, percentage: s.percentage })),
        pendingMarkingCount: submissions.filter((s) => s.status === 'submitted').length,
      };

      const resp = await authFetch('/api/gemini/group-insights', {
        method: 'POST',
        body: JSON.stringify({
          scopeTitle: 'Ithuteng Extra Lessons — Active Cohort',
          cohortSummary,
        }),
      });
      const data = await parseApiJson<{
        error?: string;
        headline: string;
        insights: Array<{ title: string; detail: string; category: string }>;
        suggestedActions: string[];
      }>(resp, 'Cohort insights failed.');
      if (!resp.ok) throw new Error(data.error || 'Cohort insights failed.');
      setCohortResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate cohort insights.');
    } finally {
      setCohortAnalyzing(false);
    }
  };

  const askTutor = async (questionOverride?: string) => {
    const questionText = (questionOverride ?? tutorQuestion).trim();
    if (!questionText || tutorLoading) return;

    const currentMode = tutorMode;
    const subj = activeTutorSubject;
    const subjName = activeTutorSubjectName;
    const userMsgId = `u-${Date.now()}`;

    if (!questionOverride) {
      setTutorQuestion('');
    }
    setTutorHistory((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', text: questionText, subjectName: subjName, mode: currentMode },
    ]);
    setTutorLoading(true);
    setError(null);

    try {
      const learnerGrade = profile.grade || 'Grade 11';
      const schoolPhase = profile.schoolPhase || getPhaseForGrade(learnerGrade);
      const curriculumTopics = subj?.topicsByGrade?.[learnerGrade] ?? subj?.learningAreas ?? [];
      const registeredSubjects = tutorSubjects.map((s) => s.name);
      const assessmentHistory = submissions
        .filter((s) => s.subjectId === (subj?.id ?? tutorSubject))
        .slice(0, 5)
        .map((s) => ({ title: s.assessmentTitle || 'Assessment', percentage: s.percentage }));
      const subjProgress = lessonProgress.filter((p) => p.subjectId === (subj?.id ?? tutorSubject));
      const completedCount = subjProgress.filter((p) => p.completed).length;

      const resp = await authFetch('/api/gemini/tutor', {
        method: 'POST',
        body: JSON.stringify({
          subjectName: subjName,
          grade: learnerGrade,
          schoolPhase,
          question: questionText,
          registeredSubjects,
          curriculumTopics,
          assessmentHistory,
          learningProgress: {
            completedLessons: completedCount,
            totalLessons: Math.max(subjProgress.length, completedCount),
          },
          mode: currentMode,
        }),
      });
      const data = await parseApiJson<TutorApiResponse>(resp, 'Tutor request failed.');
      if (!resp.ok) throw new Error(data.error || 'Tutor request failed.');

      const normalizedSections: TutorSection[] = Array.isArray(data.sections)
        ? data.sections
            .map((sec) => ({
              heading: stripLooseMarkdown(sec?.heading || ''),
              body: (sec?.body || '').replace(/^#{1,6}\s*/, '').replace(/\*\*/g, '').trim(),
              points: Array.isArray(sec?.points)
                ? sec.points.map((p) => stripLooseMarkdown(p)).filter(Boolean)
                : [],
            }))
            .filter((sec) => sec.heading || sec.body || sec.points.length > 0)
        : [];

      const rawReply = data.reply || '';
      const extracted = normalizedSections.length === 0 ? extractFollowUpsFromText(rawReply) : { body: rawReply, suggestions: [] };

      const backendFollowUps = Array.isArray(data.followUpQuestions)
        ? data.followUpQuestions.map((q) => stripLooseMarkdown(q)).filter(Boolean)
        : [];

      const followUpQuestions =
        backendFollowUps.length > 0
          ? backendFollowUps.slice(0, 4)
          : extracted.suggestions.length > 0
            ? extracted.suggestions
            : buildFallbackFollowUps(subjName, currentMode, questionText);

      setTutorHistory((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: extracted.body,
          title: data.title ? stripLooseMarkdown(data.title) : undefined,
          sections: normalizedSections.length > 0 ? normalizedSections : undefined,
          keyTakeaway: data.keyTakeaway ? stripLooseMarkdown(data.keyTakeaway) : undefined,
          followUpQuestions,
          subjectName: subjName,
          mode: currentMode,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Study Assistant.');
    } finally {
      setTutorLoading(false);
    }
  };

  const handleTutorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void askTutor();
  };

  const activeModeMeta = TUTOR_MODES.find((m) => m.id === tutorMode) ?? TUTOR_MODES[0];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0">
          <div className="h-11 w-11 rounded-xl bg-[#2457A6] text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-[#26334A] tracking-tight text-balance">
              Gemini AI Learning Centre
            </h1>
            <p className="text-sm text-slate-600 mt-0.5 leading-relaxed">
              Structured CAPS explanations, guided practice questions, and data-grounded progress summaries.
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-500 flex items-center gap-2 shrink-0 whitespace-nowrap">
          <span>{profile.grade || 'CAPS Curriculum'}</span>
          <span aria-hidden="true">·</span>
          <span>{getPhaseForGrade(profile.grade)} Phase</span>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl px-4 py-3 text-sm flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      {!aiEnabledGlobally && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl px-4 py-3 text-sm">
          AI Analysis is currently paused by the Administrator in AI Settings.
        </div>
      )}

      {/* Admin AI Governance Settings */}
      {role === 'admin' && moderationConfig && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0F766E] shrink-0" />
            <div>
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Administrator AI Control &amp; Sharing Settings
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose which AI features are active across the learner, teacher, and parent portals.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1 border-t border-slate-100 pt-3">
            {(
              [
                { key: 'allowAiAnalysis', label: 'Allow AI Analysis Globally' },
                { key: 'enableTeacherAiReports', label: 'Enable Teacher AI Reports' },
                { key: 'enableLearnerAiInsights', label: 'Enable Learner AI Assistant' },
                { key: 'enableParentAiReports', label: 'Enable Parent AI Summaries' },
                { key: 'requireAdminApprovalForParentAi', label: 'Require Admin Approval Before Parent Share' },
                { key: 'enableAiChatModeration', label: 'Enable AI-Assisted Chat Moderation' },
              ] as const
            ).map((toggle) => {
              const checked = Boolean(moderationConfig[toggle.key]);
              return (
                <label
                  key={toggle.key}
                  className="flex items-center justify-between gap-4 py-3 border-b border-slate-100 cursor-pointer group"
                >
                  <span className="text-sm text-[#26334A] group-hover:text-[#2457A6] transition-colors">
                    {toggle.label}
                  </span>
                  <span className="relative inline-flex items-center shrink-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => void onUpdateConfig({ [toggle.key]: e.target.checked })}
                      className="sr-only peer"
                    />
                    <span
                      className={`w-10 h-5 rounded-full transition-colors duration-200 ${
                        checked ? 'bg-[#2457A6]' : 'bg-slate-200'
                      }`}
                    />
                    <span
                      className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                        checked ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Teacher & Admin Performance Analysis */}
      {isStaff && aiEnabledGlobally && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Cohort Analysis */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Users className="w-5 h-5 text-[#2457A6] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  Cohort Insights Overview
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Analyse recorded subject averages, pending marking, and learners needing extra support.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void runCohortAnalysis()}
              disabled={cohortAnalyzing}
              className="w-full py-2.5 px-4 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {cohortAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analysing database metrics...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Cohort Insights</span>
                </>
              )}
            </button>

            {cohortResult && (
              <div className="border-t border-slate-100 pt-4 space-y-4">
                <p className="text-sm font-semibold text-[#26334A] leading-snug">
                  {cohortResult.headline}
                </p>
                <div className="divide-y divide-slate-100">
                  {cohortResult.insights.map((ins, i) => (
                    <div key={i} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-[#2457A6]">
                          {formatCategoryLabel(ins.category)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#26334A]">{ins.title}</span>
                      </div>
                      <FormattedAiText text={ins.detail} />
                    </div>
                  ))}
                </div>
                {cohortResult.suggestedActions.length > 0 && (
                  <div className="bg-[#F6F8FC] rounded-xl p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#26334A]">Recommended next steps</p>
                    <ol className="space-y-2">
                      {cohortResult.suggestedActions.map((act, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed">
                          <span className="h-5 w-5 rounded-full bg-[#EBF2FC] text-[#2457A6] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                            {i + 1}
                          </span>
                          <span className="pt-0.5 break-words min-w-0">{stripLooseMarkdown(act)}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Individual Learner Report Generator */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-start gap-3">
              <GraduationCap className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  Individual Learner Performance Analysis
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Generate a personalised summary grounded in assessment results, lesson completion, and attendance.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={selectedLearnerId}
                onChange={(e) => setSelectedLearnerId(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white text-[#26334A] focus:outline-none focus:border-[#2457A6]"
              >
                {learners.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.fullName} ({l.grade})
                  </option>
                ))}
              </select>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white text-[#26334A] focus:outline-none focus:border-[#2457A6]"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void runIndividualAnalysis()}
                disabled={analyzing}
                className="px-4 py-2.5 rounded-xl bg-[#25A89A] text-white text-sm font-medium hover:bg-[#1E8E82] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analysing...</span>
                  </>
                ) : (
                  <span>Analyse Learner</span>
                )}
              </button>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-[#26334A]">Generated Performance Reports</span>
                <span className="tabular-nums">{aiReports.length} total</span>
              </div>

              {aiReports.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  Select a learner and subject above to create your first performance summary.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto pr-1">
                  {aiReports.map((rep) => {
                    const tone = getStatusTone(rep.statusLabel);
                    const subjectName = subjects.find((s) => s.id === rep.subjectId)?.name || 'General';
                    return (
                      <div key={rep.id} className="py-4 first:pt-1 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#26334A] truncate">
                              {rep.targetName}
                              <span className="text-slate-400 font-normal mx-1.5">·</span>
                              <span className="font-normal text-slate-600">{subjectName}</span>
                            </p>
                            <p className={`inline-flex items-center gap-1.5 text-xs font-medium mt-1 ${tone.classes}`}>
                              {tone.icon}
                              <span>{rep.statusLabel}</span>
                            </p>
                          </div>
                          {role === 'admin' ? (
                            <button
                              type="button"
                              onClick={() => void onApproveAiReport(rep.id, !rep.approvedForParent)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                rep.approvedForParent
                                  ? 'bg-[#E8F7F5] text-[#0F766E] hover:bg-[#D5EFEA]'
                                  : 'bg-[#F6F8FC] text-[#26334A] hover:bg-slate-200/80'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{rep.approvedForParent ? 'Shared with parent' : 'Approve for parent'}</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                              {rep.approvedForParent ? 'Approved for parent' : 'Pending admin approval'}
                            </span>
                          )}
                        </div>
                        <FormattedAiText text={rep.summary} />
                        {rep.recommendations.length > 0 && (
                          <ul className="space-y-1.5 pt-1">
                            {rep.recommendations.map((r, i) => (
                              <li key={i} className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
                                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#25A89A] shrink-0" aria-hidden="true" />
                                <span className="break-words min-w-0">{stripLooseMarkdown(r)}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Parent View of Approved Reports */}
      {role === 'parent' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="font-display font-semibold text-base text-[#26334A]">
              Approved Child Progress Reports
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Teacher-reviewed academic summaries and suggested study focus areas.
            </p>
          </div>
          {aiReports.filter((r) => r.approvedForParent).length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No parent-approved AI progress summaries have been published yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {aiReports
                .filter((r) => r.approvedForParent)
                .map((rep) => {
                  const tone = getStatusTone(rep.statusLabel);
                  return (
                    <div key={rep.id} className="py-4 first:pt-1 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#26334A]">{rep.targetName}</p>
                        <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${tone.classes}`}>
                          {tone.icon}
                          <span>{rep.statusLabel}</span>
                        </p>
                      </div>
                      <FormattedAiText text={rep.summary} />
                      {rep.recommendations.length > 0 && (
                        <ul className="space-y-1.5 pt-1">
                          {rep.recommendations.map((rec, i) => (
                            <li key={i} className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
                              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#25A89A] shrink-0" aria-hidden="true" />
                              <span className="break-words min-w-0">{stripLooseMarkdown(rec)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Learner & Teacher Guided AI Study Assistant (hidden from Admin) */}
      {(role === 'learner' || role === 'teacher') && aiEnabledGlobally && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          {/* Assistant Toolbar */}
          <div className="px-6 py-5 border-b border-slate-100 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="h-9 w-9 rounded-lg bg-[#E8F7F5] text-[#0F766E] flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display font-semibold text-base text-[#26334A]">
                    Ithuteng Guided Study Assistant
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeTutorSubjectName} · {activeModeMeta.hint}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Select subject"
                  value={tutorSubject}
                  onChange={(e) => setTutorSubject(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-[#26334A] bg-white focus:outline-none focus:border-[#2457A6]"
                >
                  {tutorSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {tutorHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTutorHistory([])}
                    title="Clear conversation"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {/* Segmented Mode Control */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F6F8FC] rounded-xl">
              {TUTOR_MODES.map((m) => {
                const active = tutorMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTutorMode(m.id)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#2457A6] shadow-sm'
                        : 'text-slate-600 hover:text-[#26334A]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conversation Canvas */}
          <div className="bg-[#F6F8FC] px-4 sm:px-6 py-6 min-h-[320px] max-h-[560px] overflow-y-auto space-y-6">
            {tutorHistory.length === 0 ? (
              <div className="max-w-2xl mx-auto py-4 space-y-5">
                <div className="text-center space-y-1.5">
                  <p className="font-display text-lg font-semibold text-[#26334A]">
                    What would you like to work on in {activeTutorSubjectName}?
                  </p>
                  <p className="text-sm text-slate-500">
                    Choose a suggested question below or type your own to get a clean, step-by-step guide.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {starterQuestions.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void askTutor(prompt)}
                      disabled={tutorLoading}
                      className="text-left bg-white border border-slate-200 hover:border-[#2457A6]/50 hover:bg-[#F8FAFF] rounded-xl px-4 py-3.5 transition-colors flex items-start justify-between gap-3 group cursor-pointer disabled:opacity-60"
                    >
                      <span className="text-sm text-[#26334A] leading-snug break-words min-w-0">
                        {prompt}
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#2457A6] shrink-0 mt-0.5 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              tutorHistory.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex items-start justify-end gap-3">
                      <div className="max-w-[82%] bg-[#2457A6] text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed break-words">
                        {msg.text}
                      </div>
                      <div className="h-8 w-8 rounded-full bg-[#EBF2FC] text-[#2457A6] flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </div>
                    </div>
                  );
                }

                const hasStructured = Boolean(msg.sections && msg.sections.length > 0);
                const msgModeLabel = TUTOR_MODES.find((m) => m.id === msg.mode)?.label;

                return (
                  <div key={msg.id} className="flex items-start gap-3 min-w-0">
                    <div className="h-8 w-8 rounded-full bg-[#25A89A] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm p-5 sm:p-6 space-y-4 min-w-0">
                        {/* Response Header & Copy Action */}
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs text-slate-500">
                              <span>{msg.subjectName || activeTutorSubjectName}</span>
                              {msgModeLabel && (
                                <>
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  <span>{msgModeLabel}</span>
                                </>
                              )}
                            </p>
                            {msg.title && (
                              <h3 className="font-display font-semibold text-base text-[#26334A] leading-snug break-words">
                                {msg.title}
                              </h3>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void copyReply(msg)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-[#2457A6] hover:bg-[#F6F8FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            aria-label="Copy response"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                                <span className="text-[#0F766E]">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Response Body */}
                        {hasStructured ? (
                          <div className="space-y-5 min-w-0">
                            {msg.sections!.map((section, sIdx) => {
                              const stepMatch = section.heading.match(/^(Step\s+\d+)\s*[:.-]\s*(.*)$/i);
                              return (
                                <div
                                  key={sIdx}
                                  className={`space-y-2 min-w-0 ${
                                    sIdx > 0 ? 'pt-4 border-t border-slate-100' : ''
                                  }`}
                                >
                                  {section.heading && (
                                    <div className="flex items-start gap-3 min-w-0">
                                      <span className="h-6 w-6 rounded-full bg-[#EBF2FC] text-[#2457A6] text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
                                        {sIdx + 1}
                                      </span>
                                      <h4 className="font-display font-semibold text-[15px] text-[#26334A] leading-snug pt-0.5 break-words min-w-0">
                                        {stepMatch ? stepMatch[2] || section.heading : section.heading}
                                      </h4>
                                    </div>
                                  )}
                                  <div className={section.heading ? 'pl-9 space-y-2.5 min-w-0' : 'space-y-2.5 min-w-0'}>
                                    {section.body && <FormattedAiText text={section.body} />}
                                    {section.points.length > 0 && (
                                      <ul className="space-y-2">
                                        {section.points.map((point, pIdx) => (
                                          <li
                                            key={pIdx}
                                            className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed min-w-0"
                                          >
                                            <span
                                              className="mt-2 h-1.5 w-1.5 rounded-full bg-[#25A89A] shrink-0"
                                              aria-hidden="true"
                                            />
                                            <span className="break-words min-w-0">
                                              {renderInlineFormatting(point, `sp-${msg.id}-${sIdx}-${pIdx}`)}
                                            </span>
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <FormattedAiText text={msg.text} />
                        )}

                        {/* Key Takeaway Callout */}
                        {msg.keyTakeaway && (
                          <div className="rounded-xl bg-[#E8F7F5]/65 px-4 py-3 flex items-start gap-2.5">
                            <Lightbulb className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                            <p className="text-sm text-[#26334A] leading-relaxed break-words min-w-0">
                              <span className="font-semibold text-[#0F766E]">Key takeaway: </span>
                              {msg.keyTakeaway}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Suggested Follow-up Questions */}
                      {msg.followUpQuestions && msg.followUpQuestions.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-slate-500 pl-1">
                            Suggested follow-up questions
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {msg.followUpQuestions.map((followUp, fIdx) => (
                              <button
                                key={fIdx}
                                type="button"
                                onClick={() => void askTutor(followUp)}
                                disabled={tutorLoading}
                                className="text-left text-xs font-medium text-[#2457A6] bg-white border border-slate-200 hover:border-[#2457A6]/60 hover:bg-[#EBF2FC]/50 rounded-xl px-3.5 py-2 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <span className="break-words">{followUp}</span>
                                <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {tutorLoading && (
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-full bg-[#25A89A] text-white flex items-center justify-center shrink-0">
                  <Loader2 className="w-4 h-4 animate-spin" />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-5 py-3.5 text-sm text-slate-500">
                  Putting together a clear step-by-step explanation...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleTutorSubmit}
            className="px-4 sm:px-6 py-4 bg-white border-t border-slate-100 flex items-center gap-3"
          >
            <input
              type="text"
              value={tutorQuestion}
              onChange={(e) => setTutorQuestion(e.target.value)}
              placeholder={`Ask a ${activeTutorSubjectName} question...`}
              className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white px-4 py-2.5 text-sm text-[#26334A] placeholder:text-slate-400 focus:outline-none focus:border-[#2457A6] transition-colors"
            />
            <button
              type="submit"
              disabled={tutorLoading || !tutorQuestion.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {tutorLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{tutorLoading ? 'Thinking' : 'Ask'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
