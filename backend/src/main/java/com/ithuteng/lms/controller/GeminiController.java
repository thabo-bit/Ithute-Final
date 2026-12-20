package com.ithuteng.lms.controller;

import com.ithuteng.lms.service.GeminiService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Authenticated Google Gemini AI endpoints for assessment drafting,
 * learner/cohort diagnostics, guided CAPS tutoring, and chat moderation.
 */
@RestController
@RequestMapping("/api/gemini")
public class GeminiController {

    private final GeminiService geminiService;

    public GeminiController(GeminiService geminiService) {
        this.geminiService = geminiService;
    }

    @PostMapping("/generate-assessment")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> generateAssessment(@RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(geminiService.generateAssessment(request));
    }

    @PostMapping("/analyze-performance")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> analyzePerformance(@RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(geminiService.analyzePerformance(request));
    }

    @PostMapping({"/group-insights", "/cohort-insights"})
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> groupInsights(@RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(geminiService.groupInsights(request));
    }

    @PostMapping({"/tutor", "/study-assistant"})
    public ResponseEntity<Map<String, Object>> tutor(@RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(geminiService.tutor(request));
    }

    @PostMapping("/moderate-chat")
    public ResponseEntity<Map<String, Object>> moderateChat(@RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(geminiService.moderateChat(request));
    }

    @PostMapping("/generate-worked-example")
    public ResponseEntity<Map<String, Object>> generateWorkedExample(@RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(geminiService.generateWorkedExample(request));
    }

    @PostMapping("/generate-glossary")
    public ResponseEntity<Map<String, Object>> generateGlossary(@RequestBody Map<String, Object> request) {
        return ResponseEntity.ok(geminiService.generateGlossaryEntry(request));
    }
}
