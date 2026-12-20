package com.ithuteng.lms.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ithuteng.lms.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;

/**
 * Integrates server-side Google Gemini API calls for CAPS assessment drafting,
 * learner diagnostics, cohort insights, guided tutoring, and chat moderation.
 */
@Service
public class GeminiService {

    private final String apiKey;
    private final String model;
    private final ObjectMapper mapper;
    private final HttpClient httpClient;

    public GeminiService(
            @Value("${app.gemini.api-key:}") String apiKey,
            @Value("${app.gemini.model:gemini-2.5-flash}") String model,
            ObjectMapper mapper
    ) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = (model == null || model.isBlank()) ? "gemini-2.5-flash" : model.trim();
        this.mapper = mapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .build();
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    public Map<String, Object> generateAssessment(Map<String, Object> req) {
        String subjectName = str(req.get("subjectName"), "Mathematics");
        String grade = str(req.get("grade"), "Grade 10");
        String schoolPhase = str(req.get("schoolPhase"), "FET");
        String topic = str(req.get("topic"), "General CAPS Revision");
        String difficulty = str(req.get("difficulty"), "Intermediate");
        int questionCount = num(req.get("questionCount"), 5, 1, 30);
        int totalMarks = num(req.get("totalMarks"), 25, 5, 200);
        int timeLimitMinutes = num(req.get("timeLimitMinutes"), 25, 5, 180);
        String assessmentType = str(req.get("type"), "quiz");
        String term = str(req.get("term"), "Term 1");
        String instructionsNote = str(req.get("description"), "");

        String prompt = """
                You are a senior South African CAPS curriculum assessment author for Ithuteng Extra Lessons.
                Generate a structured CAPS assessment draft as STRICT JSON ONLY (no markdown fences, no commentary).
                Parameters:
                - Assessment Type: %s
                - Term: %s
                - Subject: %s
                - Grade: %s (%s Phase)
                - Topic: %s
                - Curriculum context topics: %s
                - Difficulty: %s
                - Number of questions: %d
                - Target Total Marks: %d
                - Time limit: %d minutes
                - Extra teacher instructions: %s

                Return a single JSON object with keys:
                {
                  "title": "concise CAPS assessment title",
                  "instructions": "clear learner instructions",
                  "questions": [
                    {
                      "id": "q-1",
                      "type": "multiple_choice" | "true_false" | "short_answer" | "fill_blank",
                      "prompt": "clear question text",
                      "options": ["option A", "option B", "option C", "option D"],
                      "correctAnswer": "exact correct option string or concise answer",
                      "marks": integer,
                      "explanation": "brief CAPS marking memorandum note"
                    }
                  ]
                }
                Ensure the marks across all %d questions sum accurately to %d, and multiple_choice questions have 4 options and true_false questions have ["True", "False"]. Do not include raw HTML tags like <u>, <b>, <i>, or <br> inside question prompts, options, or explanations — use plain readable text (or simple markdown like __word__ for underlined words and **word** for bold emphasis).
                """.formatted(
                assessmentType,
                term,
                subjectName,
                grade,
                schoolPhase,
                topic,
                String.valueOf(req.getOrDefault("curriculumTopics", List.of())),
                difficulty,
                questionCount,
                totalMarks,
                timeLimitMinutes,
                instructionsNote.isBlank() ? "Standard South African CAPS alignment." : instructionsNote,
                questionCount,
                totalMarks
        );

        Map<String, Object> parsed = callGeminiJson(prompt, 0.45);
        if (!parsed.containsKey("questions")) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Gemini did not return assessment questions.");
        }
        return parsed;
    }

    public Map<String, Object> analyzePerformance(Map<String, Object> req) {
        String learnerName = str(req.get("learnerName"), "Learner");
        String grade = str(req.get("grade"), "CAPS");
        String schoolPhase = str(req.get("schoolPhase"), "FET");
        String subjectName = str(req.get("subjectName"), "Subject");

        String prompt = """
                You are an academic mentor at Ithuteng Extra Lessons (South Africa CAPS).
                Analyze this learner's actual metrics and return STRICT JSON ONLY (no markdown fences):
                Learner: %s | Grade: %s (%s) | Focus Subject: %s
                Registered Subjects: %s
                Curriculum Topics: %s
                Learning Progress: %s
                Assessment & Attendance Metrics: %s

                Return ONLY:
                {
                  "statusLabel": one of ["Needs additional support", "Improving", "Performing well", "Requires teacher attention", "At risk of falling behind"],
                  "teacherSummary": "2-4 encouraging, concrete sentences grounded in the provided scores and attendance.",
                  "recommendations": ["3 to 5 specific, actionable CAPS study steps"]
                }
                """.formatted(
                learnerName,
                grade,
                schoolPhase,
                subjectName,
                String.valueOf(req.getOrDefault("registeredSubjects", List.of())),
                String.valueOf(req.getOrDefault("curriculumTopics", List.of())),
                toCompactJson(req.get("learningProgress")),
                toCompactJson(req.get("metrics"))
        );

        return callGeminiJson(prompt, 0.35);
    }

    public Map<String, Object> groupInsights(Map<String, Object> req) {
        String scopeTitle = str(req.get("scopeTitle"), "Active Cohort");
        String prompt = """
                You are an academic coordinator reviewing cohort analytics for %s at Ithuteng Extra Lessons (Lawley 2, South Africa).
                Cohort metrics: %s

                Return STRICT JSON ONLY:
                {
                  "headline": "concise 1-sentence executive finding",
                  "insights": [
                    { "title": "short heading", "detail": "concise data-backed explanation", "category": "achievement | support | attendance | marking" }
                  ],
                  "suggestedActions": ["3 practical teacher/admin actions for this week"]
                }
                """.formatted(scopeTitle, toCompactJson(req.get("cohortSummary")));

        return callGeminiJson(prompt, 0.35);
    }

    public Map<String, Object> tutor(Map<String, Object> req) {
        String subjectName = str(req.get("subjectName"), "Mathematics");
        String grade = str(req.get("grade"), "Grade 11");
        String schoolPhase = str(req.get("schoolPhase"), "FET");
        String question = str(req.get("question"), "");
        String mode = str(req.get("mode"), "explain");

        if (question.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please enter a question for the AI Study Assistant.");
        }

        String modeInstruction = switch (mode) {
            case "practice" -> "Include a section with 2 short CAPS-style practice questions and a brief hint for each (do not give the final answers immediately).";
            case "review_mistake" -> "Identify the most likely misunderstanding, show the correct reasoning step by step, and give a quick tip to avoid the mistake in exams.";
            default -> "Walk through the concept clearly step by step with concrete South African CAPS examples.";
        };

        String jsonPrompt = """
                You are a supportive South African CAPS Study Assistant for Ithuteng Extra Lessons.
                Learner Grade: %s (%s Phase) | Focus Subject: %s | Mode: %s
                Registered Subjects: %s
                Relevant CAPS Topics: %s
                Recent Subject Assessment History: %s
                Lesson Progress: %s

                Learner question:
                %s

                Instructions:
                - %s
                - Write clean, warm, easy-to-read plain text inside every JSON string.
                - Do NOT use markdown hashtags (#, ##, ###), asterisks (** or *), horizontal rules (---), or raw LaTeX delimiters ($, \\frac, etc.).
                - Return STRICT JSON ONLY (no code fences, no extra text) using this exact structure:
                {
                  "title": "short clear lesson title",
                  "sections": [
                    {
                      "heading": "clear step or section heading (e.g. Step 1: Understand the Rule)",
                      "body": "concise 1 to 3 sentence explanation in plain text",
                      "points": ["optional short bullet or example line"]
                    }
                  ],
                  "keyTakeaway": "one encouraging, memorable summary sentence",
                  "followUpQuestions": [
                    "concise clickable follow-up question 1",
                    "concise clickable follow-up question 2",
                    "concise clickable follow-up question 3"
                  ]
                }
                Include 2 to 4 well-organized sections and exactly 3 concise, relevant followUpQuestions that help the learner go deeper, test themselves, or connect this topic to an exam scenario.
                """.formatted(
                grade,
                schoolPhase,
                subjectName,
                mode,
                String.valueOf(req.getOrDefault("registeredSubjects", List.of())),
                String.valueOf(req.getOrDefault("curriculumTopics", List.of())),
                toCompactJson(req.getOrDefault("assessmentHistory", List.of())),
                toCompactJson(req.getOrDefault("learningProgress", Map.of())),
                question,
                modeInstruction
        );

        try {
            Map<String, Object> parsed = callGeminiJson(jsonPrompt, 0.45);
            String title = cleanPlainText(str(parsed.get("title"), ""));
            String keyTakeaway = cleanPlainText(str(parsed.get("keyTakeaway"), ""));

            List<Map<String, Object>> normalizedSections = new ArrayList<>();
            Object rawSections = parsed.get("sections");
            if (rawSections instanceof List<?> secList) {
                for (Object item : secList) {
                    if (item instanceof Map<?, ?> m) {
                        String heading = cleanPlainText(str(m.get("heading"), ""));
                        String body = cleanPlainText(str(m.get("body"), ""));
                        List<String> points = new ArrayList<>();
                        Object rawPoints = m.get("points");
                        if (rawPoints instanceof List<?> pList) {
                            for (Object p : pList) {
                                String cleanedPoint = cleanPlainText(str(p, ""));
                                if (!cleanedPoint.isEmpty()) points.add(cleanedPoint);
                            }
                        }
                        if (!heading.isEmpty() || !body.isEmpty() || !points.isEmpty()) {
                            Map<String, Object> sec = new LinkedHashMap<>();
                            sec.put("heading", heading);
                            sec.put("body", body);
                            sec.put("points", points);
                            normalizedSections.add(sec);
                        }
                    }
                }
            }

            List<String> followUps = new ArrayList<>();
            Object rawFollowUps = parsed.get("followUpQuestions");
            if (rawFollowUps instanceof List<?> fList) {
                for (Object f : fList) {
                    String q = cleanPlainText(str(f, ""));
                    if (!q.isEmpty() && followUps.size() < 4) followUps.add(q);
                }
            }
            if (followUps.isEmpty()) {
                followUps.addAll(defaultTutorFollowUps(subjectName, mode));
            }

            if (!normalizedSections.isEmpty() || !title.isEmpty()) {
                StringBuilder plainReply = new StringBuilder();
                if (!title.isEmpty()) plainReply.append(title).append("\n\n");
                for (Map<String, Object> sec : normalizedSections) {
                    String heading = String.valueOf(sec.getOrDefault("heading", ""));
                    String body = String.valueOf(sec.getOrDefault("body", ""));
                    @SuppressWarnings("unchecked")
                    List<String> points = (List<String>) sec.getOrDefault("points", List.of());
                    if (!heading.isEmpty()) plainReply.append(heading).append("\n");
                    if (!body.isEmpty()) plainReply.append(body).append("\n");
                    for (String p : points) {
                        plainReply.append("• ").append(p).append("\n");
                    }
                    plainReply.append("\n");
                }
                if (!keyTakeaway.isEmpty()) {
                    plainReply.append("Key takeaway: ").append(keyTakeaway);
                }

                Map<String, Object> response = new LinkedHashMap<>();
                response.put("reply", plainReply.toString().trim());
                response.put("title", title);
                response.put("sections", normalizedSections);
                response.put("keyTakeaway", keyTakeaway);
                response.put("followUpQuestions", followUps);
                return response;
            }
        } catch (ApiException ex) {
            if (ex.getStatus() == HttpStatus.SERVICE_UNAVAILABLE) {
                throw ex;
            }
            // Fall through to plain-text mode if JSON formatting failed
        }

        String fallbackPrompt = """
                You are a supportive South African CAPS Study Assistant for Ithuteng Extra Lessons.
                Learner Grade: %s (%s Phase) | Focus Subject: %s | Mode: %s
                Learner question: %s
                Respond in clear, structured plain text without using markdown hashtags (#), asterisks (**), horizontal rules (---), or LaTeX delimiters.
                """.formatted(grade, schoolPhase, subjectName, mode, question);
        String reply = callGeminiText(fallbackPrompt, 0.5);
        Map<String, Object> fallbackResp = new LinkedHashMap<>();
        fallbackResp.put("reply", reply);
        fallbackResp.put("followUpQuestions", defaultTutorFollowUps(subjectName, mode));
        return fallbackResp;
    }

    private static String cleanPlainText(String raw) {
        if (raw == null) return "";
        return raw
                .replaceAll("^#{1,6}\\s*", "")
                .replaceAll("\\*\\*([^*]+)\\*\\*", "$1")
                .replaceAll("`([^`]+)`", "$1")
                .replaceAll("(?m)^-{3,}$", "")
                .trim();
    }

    private static List<String> defaultTutorFollowUps(String subjectName, String mode) {
        if ("practice".equals(mode)) {
            return List.of(
                    "Show me the worked solution for the first practice question",
                    "Give me a slightly harder exam-style question on this topic",
                    "What common mistake should I watch out for in " + subjectName + "?"
            );
        }
        return List.of(
                "Give me 2 practice questions to test this concept",
                "Show a step-by-step worked example from a typical CAPS exam",
                "Explain the key rule in simpler terms"
        );
    }

    public Map<String, Object> moderateChat(Map<String, Object> req) {
        String text = str(req.get("text"), "");
        String roomContext = str(req.get("roomContext"), "School Chat");
        if (text.isBlank()) {
            return Map.of("flagged", false, "reason", "", "suggestedWarning", "");
        }

        String prompt = """
                Evaluate this student/school chat message for safety, bullying, profanity, harassment, or severe disrespect in a South African school portal (%s).
                Message: "%s"
                Return STRICT JSON ONLY:
                {
                  "flagged": boolean,
                  "reason": "short neutral reason if flagged, empty string otherwise",
                  "suggestedWarning": "polite reminder if flagged, empty string otherwise"
                }
                """.formatted(roomContext, text.replace("\"", "\\\""));

        try {
            return callGeminiJson(prompt, 0.1);
        } catch (ApiException ex) {
            // Do not crash chat moderation when AI key is missing or temporarily unavailable
            return Map.of("flagged", false, "reason", "", "suggestedWarning", "");
        }
    }

    public Map<String, Object> generateWorkedExample(Map<String, Object> req) {
        String subject = str(req.get("subject"), "Mathematics");
        String grade = str(req.get("grade"), "Grade 10");
        String topic = str(req.get("topic"), "General CAPS Problem");
        String difficulty = str(req.get("difficulty"), "Intermediate");

        String prompt = """
                You are an experienced South African CAPS educator at Ithuteng Extra Lessons.
                Create ONE clear, step-by-step worked example for learners as STRICT JSON ONLY (no markdown fences, no commentary).
                Parameters:
                - Subject: %s
                - Grade: %s
                - Topic: %s
                - Difficulty: %s

                Return ONLY this JSON object:
                {
                  "subject": "%s",
                  "topic": "concise subtopic title",
                  "problem": "clear question or calculation problem in plain readable text (avoid raw LaTeX delimiters)",
                  "hint": "1 helpful guiding hint without giving away the answer",
                  "steps": ["Step 1 explanation", "Step 2 explanation", "Step 3 explanation"],
                  "answer": "clear final answer with units if applicable"
                }
                Include 3 to 5 logical steps that a learner can reveal one by one.
                """.formatted(subject, grade, topic, difficulty, subject.replace("\"", "\\\""));

        Map<String, Object> parsed = callGeminiJson(prompt, 0.45);
        if (!parsed.containsKey("problem") || !parsed.containsKey("steps")) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Gemini did not return a valid worked example.");
        }
        return parsed;
    }

    public Map<String, Object> generateGlossaryEntry(Map<String, Object> req) {
        String term = str(req.get("term"), "");
        String subject = str(req.get("subject"), "General CAPS");
        String grade = str(req.get("grade"), "Grade 10");
        if (term.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please enter a term to define.");
        }

        String prompt = """
                You are a multilingual South African CAPS curriculum specialist at Ithuteng Extra Lessons.
                Define the following term clearly for learners (%s) in all 5 portal languages as STRICT JSON ONLY (no markdown fences, no commentary).
                Term: %s
                Subject: %s

                Return ONLY this JSON object:
                {
                  "term": "%s",
                  "subject": "%s",
                  "en": "clear learner-friendly English definition",
                  "zu": "clear accurate isiZulu definition",
                  "st": "clear accurate Sesotho definition",
                  "nso": "clear accurate Sepedi (Northern Sotho) definition",
                  "af": "clear accurate Afrikaans definition"
                }
                Keep each definition concise (1 to 2 sentences) and accurate for South African school learners.
                """.formatted(grade, term, subject, term.replace("\"", "\\\""), subject.replace("\"", "\\\""));

        Map<String, Object> parsed = callGeminiJson(prompt, 0.35);
        if (!parsed.containsKey("en")) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Gemini did not return a valid glossary definition.");
        }
        return parsed;
    }

    private Map<String, Object> callGeminiJson(String prompt, double temperature) {
        String raw = callGeminiRaw(prompt, temperature, "application/json");
        String cleaned = stripCodeFences(raw);
        try {
            return mapper.readValue(cleaned, new TypeReference<>() {});
        } catch (Exception e) {
            int start = cleaned.indexOf('{');
            int end = cleaned.lastIndexOf('}');
            if (start >= 0 && end > start) {
                try {
                    return mapper.readValue(cleaned.substring(start, end + 1), new TypeReference<>() {});
                } catch (Exception ignored) {}
            }
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Gemini returned an unreadable JSON payload.");
        }
    }

    private String callGeminiText(String prompt, double temperature) {
        return callGeminiRaw(prompt, temperature, "text/plain");
    }

    private String callGeminiRaw(String prompt, double temperature, String responseMimeType) {
        if (!isConfigured()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Gemini AI is not configured on the Spring Boot backend (set GEMINI_API_KEY)."
            );
        }
        try {
            String encodedModel = URLEncoder.encode(model, StandardCharsets.UTF_8);
            String endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + encodedModel + ":generateContent";

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))));
            Map<String, Object> genCfg = new LinkedHashMap<>();
            genCfg.put("temperature", temperature);
            if ("application/json".equals(responseMimeType)) {
                genCfg.put("responseMimeType", "application/json");
            }
            body.put("generationConfig", genCfg);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(60))
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();

            HttpResponse<String> resp = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new ApiException(
                        HttpStatus.BAD_GATEWAY,
                        "Gemini API returned HTTP " + resp.statusCode() + ". Check GEMINI_API_KEY and GEMINI_MODEL."
                );
            }

            Map<String, Object> root = mapper.readValue(resp.body(), new TypeReference<>() {});
            Object candidatesObj = root.get("candidates");
            if (!(candidatesObj instanceof List<?> candidates) || candidates.isEmpty()) {
                throw new ApiException(HttpStatus.BAD_GATEWAY, "Gemini returned no response candidates.");
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> first = (Map<String, Object>) candidates.get(0);
            @SuppressWarnings("unchecked")
            Map<String, Object> content = (Map<String, Object>) first.get("content");
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> parts = content != null ? (List<Map<String, Object>>) content.get("parts") : List.of();
            if (parts == null || parts.isEmpty()) {
                throw new ApiException(HttpStatus.BAD_GATEWAY, "Gemini returned an empty response.");
            }
            return String.valueOf(parts.get(0).getOrDefault("text", ""));
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Unable to reach Gemini API: " + ex.getMessage());
        }
    }

    private String toCompactJson(Object obj) {
        try {
            return mapper.writeValueAsString(obj != null ? obj : Map.of());
        } catch (Exception e) {
            return "{}";
        }
    }

    private static String stripCodeFences(String raw) {
        if (raw == null) return "";
        String t = raw.trim();
        if (t.startsWith("```")) {
            int nl = t.indexOf('\n');
            if (nl >= 0) t = t.substring(nl + 1);
            if (t.endsWith("```")) t = t.substring(0, t.length() - 3);
        }
        return t.trim();
    }

    private static String str(Object o, String fallback) {
        if (o == null) return fallback;
        String s = String.valueOf(o).trim();
        return s.isEmpty() ? fallback : s;
    }

    private static int num(Object o, int fallback, int min, int max) {
        int val = fallback;
        if (o instanceof Number n) {
            val = n.intValue();
        } else if (o != null) {
            try {
                val = Integer.parseInt(String.valueOf(o).trim());
            } catch (NumberFormatException ignored) {}
        }
        return Math.max(min, Math.min(max, val));
    }
}
