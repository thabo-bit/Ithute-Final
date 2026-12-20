package com.ithuteng.lms.service;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;

/**
 * Computes institutional, teacher-scoped, and personal learner analytics reports
 * matching src/lib/analyticsEngine.ts.
 */
@Service
public class AnalyticsService {

    @SuppressWarnings("unchecked")
    public Map<String, Object> compute(Map<String, Object> req, boolean isStaff) {
        List<Map<String, Object>> subjects = asListOfMaps(req.get("subjects"), 250);
        List<Map<String, Object>> submissions = asListOfMaps(req.get("submissions"), 3000);
        List<Map<String, Object>> attendance = asListOfMaps(req.get("attendance"), 5000);
        List<Map<String, Object>> directory = asListOfMaps(req.get("directory"), 1000);

        Map<String, Map<String, Object>> subjectMap = new HashMap<>();
        for (Map<String, Object> s : subjects) {
            String id = str(s.get("id"));
            if (!id.isEmpty()) subjectMap.put(id, s);
        }

        Map<String, Map<String, Object>> dirByUid = new HashMap<>();
        for (Map<String, Object> d : directory) {
            String authUid = str(d.get("authUid"));
            String id = str(d.get("id"));
            if (!authUid.isEmpty()) dirByUid.put(authUid, d);
            if (!id.isEmpty()) dirByUid.put(id, d);
        }

        List<Integer> scores = new ArrayList<>();
        int markedSubmissions = 0;
        Map<String, List<Integer>> subjectStats = new LinkedHashMap<>();
        Map<String, List<Integer>> phaseStats = new LinkedHashMap<>();
        Map<String, LearnerScoreStats> learnerScores = new LinkedHashMap<>();

        for (Map<String, Object> sub : submissions) {
            int pct = resolvePercentage(sub);
            scores.add(pct);
            if ("marked".equals(str(sub.get("status")))) {
                markedSubmissions++;
            }
            String subjectId = str(sub.get("subjectId"));
            subjectStats.computeIfAbsent(subjectId, k -> new ArrayList<>()).add(pct);

            Map<String, Object> subj = subjectMap.get(subjectId);
            String phase = subj != null && !str(subj.get("phase")).isEmpty() ? str(subj.get("phase")) : "General CAPS";
            phaseStats.computeIfAbsent(phase, k -> new ArrayList<>()).add(pct);

            String learnerUid = str(sub.get("learnerUid"));
            if (!learnerUid.isEmpty()) {
                LearnerScoreStats ls = learnerScores.computeIfAbsent(learnerUid,
                        k -> new LearnerScoreStats(str(sub.get("learnerName"))));
                ls.scores.add(pct);
            }
        }

        int totalSubmissions = submissions.size();
        int meanPct = scores.isEmpty() ? 0 : (int) Math.round(scores.stream().mapToInt(i -> i).average().orElse(0));
        int medianPct = computeMedian(scores);
        long passCount = scores.stream().filter(s -> s >= 50).count();
        long distinctionCount = scores.stream().filter(s -> s >= 80).count();
        int passRate = totalSubmissions > 0 ? (int) Math.round((passCount * 100.0) / totalSubmissions) : 0;
        int distinctionRate = totalSubmissions > 0 ? (int) Math.round((distinctionCount * 100.0) / totalSubmissions) : 0;

        int presentCount = 0;
        int lateCount = 0;
        int absentCount = 0;
        Map<String, LearnerAttStats> learnerAtt = new LinkedHashMap<>();

        for (Map<String, Object> rec : attendance) {
            String learnerUid = str(rec.get("learnerUid"));
            if (learnerUid.isEmpty()) continue;
            LearnerAttStats la = learnerAtt.computeIfAbsent(learnerUid,
                    k -> new LearnerAttStats(str(rec.get("learnerName"))));
            la.total++;
            String status = str(rec.get("status"));
            if ("present".equals(status)) {
                presentCount++;
                la.present++;
            } else if ("late".equals(status)) {
                lateCount++;
                la.late++;
            } else {
                absentCount++;
            }
        }

        int totalAtt = presentCount + lateCount + absentCount;
        int attendanceRate = totalAtt > 0
                ? (int) Math.round(((presentCount + lateCount * 0.5) * 100.0) / totalAtt)
                : 0;

        int[] bandsMin = {0, 30, 50, 70, 80};
        int[] bandsMax = {29, 49, 69, 79, 100};
        String[] bandKeys = {"0-29%", "30-49%", "50-69%", "70-79%", "80-100%"};
        String[] bandLabels = {"Needs Support", "Developing", "Competent", "Merit", "Distinction"};
        int[] bandCounts = new int[5];
        for (int pct : scores) {
            for (int i = 0; i < 5; i++) {
                if (pct >= bandsMin[i] && pct <= bandsMax[i]) {
                    bandCounts[i]++;
                    break;
                }
            }
        }
        List<Map<String, Object>> scoreDistribution = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            Map<String, Object> b = new LinkedHashMap<>();
            b.put("band", bandKeys[i]);
            b.put("label", bandLabels[i]);
            b.put("count", bandCounts[i]);
            b.put("share", totalSubmissions > 0 ? (int) Math.round((bandCounts[i] * 100.0) / totalSubmissions) : 0);
            scoreDistribution.add(b);
        }

        List<Map<String, Object>> subjectPerformance = new ArrayList<>();
        for (var entry : subjectStats.entrySet()) {
            String sid = entry.getKey();
            List<Integer> vals = entry.getValue();
            Map<String, Object> subj = subjectMap.get(sid);
            int avg = (int) Math.round(vals.stream().mapToInt(i -> i).average().orElse(0));
            int highest = vals.stream().mapToInt(i -> i).max().orElse(0);
            int lowest = vals.stream().mapToInt(i -> i).min().orElse(0);
            long passes = vals.stream().filter(v -> v >= 50).count();

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("subjectId", sid);
            row.put("code", subj != null && !str(subj.get("code")).isEmpty()
                    ? str(subj.get("code"))
                    : sid.substring(0, Math.min(8, sid.length())).toUpperCase());
            row.put("name", subj != null && !str(subj.get("name")).isEmpty() ? str(subj.get("name")) : "Subject");
            row.put("phase", subj != null && !str(subj.get("phase")).isEmpty() ? str(subj.get("phase")) : "CAPS");
            row.put("averagePercentage", avg);
            row.put("highestScore", highest);
            row.put("lowestScore", lowest);
            row.put("passRate", (int) Math.round((passes * 100.0) / vals.size()));
            row.put("submissionCount", vals.size());
            subjectPerformance.add(row);
        }
        subjectPerformance.sort((a, b) -> Integer.compare(
                ((Number) b.get("averagePercentage")).intValue(),
                ((Number) a.get("averagePercentage")).intValue()
        ));

        List<String> phaseOrder = List.of("Foundation", "Intermediate", "Senior", "FET", "General CAPS");
        List<Map<String, Object>> phaseBreakdown = new ArrayList<>();
        for (var entry : phaseStats.entrySet()) {
            List<Integer> vals = entry.getValue();
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("phase", entry.getKey());
            row.put("averagePercentage", (int) Math.round(vals.stream().mapToInt(i -> i).average().orElse(0)));
            long pCount = vals.stream().filter(v -> v >= 50).count();
            row.put("passRate", (int) Math.round((pCount * 100.0) / vals.size()));
            row.put("submissionCount", vals.size());
            phaseBreakdown.add(row);
        }
        phaseBreakdown.sort(Comparator.comparingInt(a -> phaseOrder.indexOf(str(a.get("phase")))));

        List<Integer> highAttScores = new ArrayList<>();
        List<Integer> lowAttScores = new ArrayList<>();
        int highAttLearners = 0;
        int lowAttLearners = 0;

        for (var entry : learnerScores.entrySet()) {
            LearnerAttStats att = learnerAtt.get(entry.getKey());
            if (att == null || att.total == 0) continue;
            int attRate = (int) Math.round(((att.present + att.late * 0.5) * 100.0) / att.total);
            int avgScore = (int) Math.round(entry.getValue().scores.stream().mapToInt(i -> i).average().orElse(0));
            if (attRate >= 80) {
                highAttLearners++;
                highAttScores.add(avgScore);
            } else {
                lowAttLearners++;
                lowAttScores.add(avgScore);
            }
        }

        List<Map<String, Object>> watchlist = new ArrayList<>();
        if (isStaff) {
            Set<String> allUids = new LinkedHashSet<>();
            allUids.addAll(learnerScores.keySet());
            allUids.addAll(learnerAtt.keySet());
            for (String uid : allUids) {
                LearnerScoreStats sEntry = learnerScores.get(uid);
                LearnerAttStats aEntry = learnerAtt.get(uid);
                int avgScore = (sEntry != null && !sEntry.scores.isEmpty())
                        ? (int) Math.round(sEntry.scores.stream().mapToInt(i -> i).average().orElse(0))
                        : 100;
                int attRate = (aEntry != null && aEntry.total > 0)
                        ? (int) Math.round(((aEntry.present + aEntry.late * 0.5) * 100.0) / aEntry.total)
                        : 100;

                boolean lowScore = sEntry != null && !sEntry.scores.isEmpty() && avgScore < 50;
                boolean lowAtt = aEntry != null && aEntry.total > 0 && attRate < 75;
                if (lowScore || lowAtt) {
                    Map<String, Object> dir = dirByUid.get(uid);
                    Map<String, Object> w = new LinkedHashMap<>();
                    w.put("learnerUid", uid);
                    w.put("learnerName", dir != null && !str(dir.get("fullName")).isEmpty()
                            ? str(dir.get("fullName"))
                            : (!str(sEntry != null ? sEntry.name : null).isEmpty()
                                ? sEntry.name
                                : (aEntry != null && !str(aEntry.name).isEmpty() ? aEntry.name : "Learner")));
                    w.put("grade", dir != null && !str(dir.get("grade")).isEmpty() ? str(dir.get("grade")) : "CAPS");
                    w.put("averageScore", (sEntry != null && !sEntry.scores.isEmpty()) ? avgScore : 0);
                    w.put("attendanceRate", (aEntry != null && aEntry.total > 0) ? attRate : 100);
                    w.put("reason", lowScore && lowAtt
                            ? "Below 50% assessment average and < 75% attendance"
                            : (lowScore ? "Assessment average below 50%" : "Attendance below 75%"));
                    watchlist.add(w);
                }
            }
            watchlist.sort(Comparator.comparingInt(w -> ((Number) w.get("averageScore")).intValue()));
        }

        Set<String> activeSet = new LinkedHashSet<>();
        activeSet.addAll(learnerScores.keySet());
        activeSet.addAll(learnerAtt.keySet());

        Map<String, Object> overview = new LinkedHashMap<>();
        overview.put("totalSubmissions", totalSubmissions);
        overview.put("markedSubmissions", markedSubmissions);
        overview.put("meanPercentage", meanPct);
        overview.put("medianPercentage", medianPct);
        overview.put("passRate", passRate);
        overview.put("distinctionRate", distinctionRate);
        overview.put("attendanceRate", attendanceRate);
        overview.put("presentCount", presentCount);
        overview.put("lateCount", lateCount);
        overview.put("absentCount", absentCount);
        overview.put("uniqueLearnersActive", activeSet.size());
        overview.put("supportAttentionCount", watchlist.size());

        Map<String, Object> attCorr = new LinkedHashMap<>();
        attCorr.put("highAttendanceAvgScore", highAttScores.isEmpty()
                ? null : (int) Math.round(highAttScores.stream().mapToInt(i -> i).average().orElse(0)));
        attCorr.put("lowAttendanceAvgScore", lowAttScores.isEmpty()
                ? null : (int) Math.round(lowAttScores.stream().mapToInt(i -> i).average().orElse(0)));
        attCorr.put("highAttendanceLearners", highAttLearners);
        attCorr.put("lowAttendanceLearners", lowAttLearners);

        boolean hasTeacherScope = req.get("teacherScope") instanceof Map<?, ?> ts && Boolean.TRUE.equals(ts.get("scoped"));
        String scope = !isStaff ? "personal" : (hasTeacherScope ? "teacher_subject" : "institution");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("generatedAt", Instant.now().toString());
        result.put("scope", scope);
        result.put("overview", overview);
        result.put("scoreDistribution", scoreDistribution);
        result.put("subjectPerformance", subjectPerformance);
        result.put("phaseBreakdown", phaseBreakdown);
        result.put("attendanceCorrelation", attCorr);
        result.put("watchlist", watchlist.size() > 20 ? watchlist.subList(0, 20) : watchlist);
        return result;
    }

    private static int resolvePercentage(Map<String, Object> sub) {
        if (sub.get("percentage") instanceof Number n) {
            return Math.min(100, Math.max(0, (int) Math.round(n.doubleValue())));
        }
        double raw = 0;
        if (sub.get("finalScore") instanceof Number n) raw = n.doubleValue();
        else if (sub.get("autoScore") instanceof Number n) raw = n.doubleValue();
        double total = (sub.get("totalMarks") instanceof Number t && t.doubleValue() > 0) ? t.doubleValue() : 100.0;
        return Math.min(100, Math.max(0, (int) Math.round((raw / total) * 100.0)));
    }

    private static int computeMedian(List<Integer> values) {
        if (values.isEmpty()) return 0;
        List<Integer> sorted = new ArrayList<>(values);
        Collections.sort(sorted);
        int mid = sorted.size() / 2;
        if (sorted.size() % 2 == 0) {
            return Math.round((sorted.get(mid - 1) + sorted.get(mid)) / 2f);
        }
        return sorted.get(mid);
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> asListOfMaps(Object raw, int limit) {
        if (!(raw instanceof List<?> list)) return List.of();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Map<?, ?> m) {
                out.add((Map<String, Object>) m);
                if (out.size() >= limit) break;
            }
        }
        return out;
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    private static class LearnerScoreStats {
        final String name;
        final List<Integer> scores = new ArrayList<>();
        LearnerScoreStats(String name) { this.name = name; }
    }

    private static class LearnerAttStats {
        final String name;
        int present = 0;
        int late = 0;
        int total = 0;
        LearnerAttStats(String name) { this.name = name; }
    }
}
