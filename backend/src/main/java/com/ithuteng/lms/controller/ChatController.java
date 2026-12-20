package com.ithuteng.lms.controller;

import com.ithuteng.lms.config.JsonHelper;
import com.ithuteng.lms.exception.ApiException;
import com.ithuteng.lms.model.ChatMessageEntity;
import com.ithuteng.lms.model.ChatPollEntity;
import com.ithuteng.lms.model.ChatPollVoteEntity;
import com.ithuteng.lms.model.ChatRoomEntity;
import com.ithuteng.lms.repository.ChatMessageRepository;
import com.ithuteng.lms.repository.ChatPollRepository;
import com.ithuteng.lms.repository.ChatPollVoteRepository;
import com.ithuteng.lms.repository.ChatRoomRepository;
import com.ithuteng.lms.security.JwtPrincipal;
import com.ithuteng.lms.security.JwtService;
import com.ithuteng.lms.service.PortalMapperService;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/chat-rooms")
public class ChatController {

    private final ChatRoomRepository roomRepo;
    private final ChatMessageRepository msgRepo;
    private final ChatPollRepository pollRepo;
    private final ChatPollVoteRepository voteRepo;
    private final JwtService jwtService;
    private final JsonHelper json;
    private final PortalMapperService mapper;

    public ChatController(
            ChatRoomRepository roomRepo,
            ChatMessageRepository msgRepo,
            ChatPollRepository pollRepo,
            ChatPollVoteRepository voteRepo,
            JwtService jwtService,
            JsonHelper json,
            PortalMapperService mapper
    ) {
        this.roomRepo = roomRepo;
        this.msgRepo = msgRepo;
        this.pollRepo = pollRepo;
        this.voteRepo = voteRepo;
        this.jwtService = jwtService;
        this.json = json;
        this.mapper = mapper;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> createRoom(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String name = str(req.get("name"));
        if (name.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "Channel name is required.");

        ChatRoomEntity r = new ChatRoomEntity();
        r.setId(mapper.newId("room"));
        r.setName(name);
        r.setType(nonEmpty(req.get("type"), "group"));
        r.setSubjectId(nullable(req.get("subjectId")));
        r.setParticipantUidsJson(json.toJson(req.getOrDefault("participantUids", List.of())));
        r.setLocked(Boolean.TRUE.equals(req.get("isLocked")));
        r.setCreatedByUid(principal.uid());
        r.setCreatedAt(Instant.now());
        r.setUpdatedAt(Instant.now());

        roomRepo.save(r);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toChatRoom(r));
    }

    @RequestMapping(value = "/{id}", method = {RequestMethod.PATCH, RequestMethod.PUT})
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> updateRoom(
            @PathVariable String id,
            @RequestBody Map<String, Object> updates
    ) {
        ChatRoomEntity r = roomRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Chat channel not found."));
        if (updates.containsKey("name")) r.setName(nonEmpty(updates.get("name"), r.getName()));
        if (updates.containsKey("type")) r.setType(nonEmpty(updates.get("type"), r.getType()));
        if (updates.containsKey("subjectId")) r.setSubjectId(nullable(updates.get("subjectId")));
        if (updates.containsKey("participantUids")) r.setParticipantUidsJson(json.toJson(updates.get("participantUids")));
        if (updates.containsKey("isLocked")) r.setLocked(Boolean.TRUE.equals(updates.get("isLocked")));
        r.setUpdatedAt(Instant.now());

        roomRepo.save(r);
        return ResponseEntity.ok(mapper.toChatRoom(r));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    @Transactional
    public ResponseEntity<Map<String, Object>> deleteRoom(@PathVariable String id) {
        List<ChatPollEntity> polls = pollRepo.findByRoomIdOrderByCreatedAtDesc(id);
        for (ChatPollEntity p : polls) {
            voteRepo.deleteByPollId(p.getId());
        }
        pollRepo.deleteByRoomId(id);
        msgRepo.deleteByRoomId(id);
        roomRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @GetMapping("/{roomId}/messages")
    public ResponseEntity<List<Map<String, Object>>> listMessages(@PathVariable String roomId) {
        return ResponseEntity.ok(
                msgRepo.findByRoomIdOrderByCreatedAtAsc(roomId).stream()
                        .map(mapper::toChatMessage)
                        .toList()
        );
    }

    @PostMapping("/{roomId}/messages")
    public ResponseEntity<Map<String, Object>> sendMessage(
            @PathVariable String roomId,
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        ChatRoomEntity room = roomRepo.findById(roomId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Chat channel not found."));
        boolean isStaff = "admin".equalsIgnoreCase(principal.role()) || "teacher".equalsIgnoreCase(principal.role());
        if (room.isLocked() && !isStaff) {
            throw new ApiException(HttpStatus.FORBIDDEN, "This channel is currently locked by staff.");
        }

        ChatMessageEntity msg = new ChatMessageEntity();
        msg.setId(mapper.newId("msg"));
        msg.setRoomId(roomId);
        msg.setSenderUid(principal.uid());
        msg.setSenderName(nonEmpty(req.get("senderName"), principal.fullName()));
        msg.setSenderRole(principal.role());
        msg.setText(rawStr(req.get("text")));
        msg.setAttachmentUrl(nullable(req.get("attachmentUrl")));
        msg.setAttachmentName(nullable(req.get("attachmentName")));
        msg.setAttachmentKind(nonEmpty(req.get("attachmentKind"), "text"));
        msg.setAttachmentMime(nullable(req.get("attachmentMime")));
        msg.setReplyToId(nullable(req.get("replyToId")));
        msg.setReplyToSender(nullable(req.get("replyToSender")));
        msg.setReplyToText(nullable(req.get("replyToText")));
        msg.setReactionsJson(json.toJson(req.getOrDefault("reactions", Map.of())));
        msg.setFlagged(Boolean.TRUE.equals(req.get("flagged")));
        msg.setFlagReason(nullable(req.get("flagReason")));
        msg.setModerationStatus(nonEmpty(req.get("moderationStatus"), msg.isFlagged() ? "flagged" : "clean"));
        msg.setCreatedAt(Instant.now());

        msgRepo.save(msg);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toChatMessage(msg));
    }

    @PatchMapping("/{roomId}/messages/{messageId}")
    public ResponseEntity<Map<String, Object>> updateMessage(
            @PathVariable String roomId,
            @PathVariable String messageId,
            @RequestBody Map<String, Object> updates,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        ChatMessageEntity msg = msgRepo.findById(messageId)
                .filter(m -> roomId.equals(m.getRoomId()))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Message not found."));

        boolean isStaff = "admin".equalsIgnoreCase(principal.role()) || "teacher".equalsIgnoreCase(principal.role());
        boolean isOwner = principal.uid().equals(msg.getSenderUid());

        if (updates.containsKey("reactions")) {
            msg.setReactionsJson(json.toJson(updates.get("reactions")));
        }
        if (updates.containsKey("text") || updates.containsKey("deleted")) {
            if (!isStaff && !isOwner) {
                throw new ApiException(HttpStatus.FORBIDDEN, "You can only edit or delete your own messages.");
            }
            if (updates.containsKey("text")) {
                msg.setText(rawStr(updates.get("text")));
                msg.setEdited(true);
                msg.setEditedAt(Instant.now());
            }
            if (Boolean.TRUE.equals(updates.get("deleted"))) {
                msg.setDeleted(true);
                msg.setDeletedByUid(principal.uid());
                msg.setText("Message removed");
            }
        }
        if (isStaff || isOwner) {
            if (updates.containsKey("flagged")) msg.setFlagged(Boolean.TRUE.equals(updates.get("flagged")));
            if (updates.containsKey("flagReason")) msg.setFlagReason(nullable(updates.get("flagReason")));
            if (updates.containsKey("moderationStatus")) {
                msg.setModerationStatus(nonEmpty(updates.get("moderationStatus"), msg.getModerationStatus()));
            }
        }

        msgRepo.save(msg);
        return ResponseEntity.ok(mapper.toChatMessage(msg));
    }

    @GetMapping("/{roomId}/polls")
    public ResponseEntity<List<Map<String, Object>>> listPolls(
            @PathVariable String roomId,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        return ResponseEntity.ok(
                pollRepo.findByRoomIdOrderByCreatedAtDesc(roomId).stream()
                        .map(p -> formatPoll(p, principal))
                        .toList()
        );
    }

    @PostMapping("/{roomId}/polls")
    public ResponseEntity<Map<String, Object>> createPoll(
            @PathVariable String roomId,
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String question = str(req.get("question"));
        List<?> rawOptions = req.get("options") instanceof List<?> l ? l : List.of();
        if (question.isEmpty() || rawOptions.size() < 2) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Poll question and at least 2 options are required.");
        }

        List<Map<String, Object>> opts = new ArrayList<>();
        int idx = 1;
        for (Object o : rawOptions) {
            String text = str(o);
            if (!text.isEmpty()) {
                opts.add(Map.of("id", "opt-" + idx++, "text", text));
            }
        }
        if (opts.size() < 2) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please provide at least 2 non-empty poll options.");
        }

        ChatPollEntity p = new ChatPollEntity();
        p.setId(mapper.newId("poll"));
        p.setRoomId(roomId);
        p.setQuestion(question);
        p.setOptionsJson(json.toJson(opts));
        p.setAllowMultiple(Boolean.TRUE.equals(req.get("allowMultiple")));
        p.setClosed(false);
        p.setCreatedByUid(principal.uid());
        p.setCreatedAt(Instant.now());

        pollRepo.save(p);
        return ResponseEntity.status(HttpStatus.CREATED).body(formatPoll(p, principal));
    }

    @PostMapping("/{roomId}/polls/{pollId}/vote")
    @Transactional
    public ResponseEntity<Map<String, Object>> votePoll(
            @PathVariable String roomId,
            @PathVariable String pollId,
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        ChatPollEntity poll = pollRepo.findById(pollId)
                .filter(p -> roomId.equals(p.getRoomId()))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Poll not found."));
        if (poll.isClosed()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "This poll is closed.");
        }

        List<?> rawIds = req.get("optionIds") instanceof List<?> l ? l : List.of();
        List<String> optionIds = rawIds.stream().map(ChatController::str).filter(s -> !s.isEmpty()).distinct().toList();
        if (optionIds.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Select at least one option.");
        }
        if (!poll.isAllowMultiple() && optionIds.size() > 1) {
            optionIds = List.of(optionIds.get(0));
        }

        String voterHash = jwtService.hmacSha256Hex(pollId + ":" + principal.uid());
        voteRepo.deleteByPollIdAndVoterHash(pollId, voterHash);

        for (String optId : optionIds) {
            ChatPollVoteEntity v = new ChatPollVoteEntity();
            v.setId(mapper.newId("vote"));
            v.setPollId(pollId);
            v.setVoterHash(voterHash);
            v.setOptionId(optId);
            v.setCreatedAt(Instant.now());
            voteRepo.save(v);
        }

        return ResponseEntity.ok(formatPoll(poll, principal));
    }

    @PatchMapping("/{roomId}/polls/{pollId}/close")
    public ResponseEntity<Map<String, Object>> toggleClosePoll(
            @PathVariable String roomId,
            @PathVariable String pollId,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        ChatPollEntity poll = pollRepo.findById(pollId)
                .filter(p -> roomId.equals(p.getRoomId()))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Poll not found."));
        ensureCanManagePoll(poll, principal);
        boolean nextClosed = !poll.isClosed();
        poll.setClosed(nextClosed);
        poll.setClosedAt(nextClosed ? Instant.now() : null);
        pollRepo.save(poll);
        return ResponseEntity.ok(formatPoll(poll, principal));
    }

    @DeleteMapping("/{roomId}/polls/{pollId}")
    @Transactional
    public ResponseEntity<Map<String, Object>> deletePoll(
            @PathVariable String roomId,
            @PathVariable String pollId,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        ChatPollEntity poll = pollRepo.findById(pollId)
                .filter(p -> roomId.equals(p.getRoomId()))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Poll not found."));
        ensureCanManagePoll(poll, principal);
        voteRepo.deleteByPollId(pollId);
        pollRepo.deleteById(pollId);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    private Map<String, Object> formatPoll(ChatPollEntity poll, JwtPrincipal principal) {
        List<Map<String, Object>> rawOpts = json.toMapList(poll.getOptionsJson());
        List<ChatPollVoteEntity> votes = voteRepo.findByPollId(poll.getId());

        Map<String, Integer> countsByOpt = new HashMap<>();
        Set<String> uniqueVoterHashes = new HashSet<>();
        String myHash = jwtService.hmacSha256Hex(poll.getId() + ":" + principal.uid());
        List<String> myOptionIds = new ArrayList<>();

        for (ChatPollVoteEntity v : votes) {
            countsByOpt.merge(v.getOptionId(), 1, Integer::sum);
            uniqueVoterHashes.add(v.getVoterHash());
            if (myHash.equals(v.getVoterHash())) {
                myOptionIds.add(v.getOptionId());
            }
        }

        int totalVotes = votes.size();
        int totalVoters = uniqueVoterHashes.size();
        List<Map<String, Object>> formattedOpts = new ArrayList<>();
        for (Map<String, Object> o : rawOpts) {
            String optId = str(o.get("id"));
            int count = countsByOpt.getOrDefault(optId, 0);
            int pct = totalVoters > 0 ? (int) Math.round((count * 100.0) / totalVoters) : 0;
            formattedOpts.add(Map.of(
                    "id", optId,
                    "text", str(o.get("text")),
                    "voteCount", count,
                    "percentage", Math.min(100, pct)
            ));
        }

        boolean canManage = "admin".equalsIgnoreCase(principal.role())
                || "teacher".equalsIgnoreCase(principal.role())
                || principal.uid().equals(poll.getCreatedByUid());

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", poll.getId());
        m.put("roomId", poll.getRoomId());
        m.put("question", poll.getQuestion());
        m.put("allowMultiple", poll.isAllowMultiple());
        m.put("isAnonymous", true);
        m.put("isClosed", poll.isClosed());
        m.put("closedAt", poll.getClosedAt() != null ? poll.getClosedAt().toString() : null);
        m.put("createdAt", poll.getCreatedAt() != null ? poll.getCreatedAt().toString() : null);
        m.put("totalVoters", totalVoters);
        m.put("totalVotes", totalVotes);
        m.put("myOptionIds", myOptionIds);
        m.put("canManage", canManage);
        m.put("options", formattedOpts);
        return m;
    }

    private void ensureCanManagePoll(ChatPollEntity poll, JwtPrincipal principal) {
        boolean allowed = "admin".equalsIgnoreCase(principal.role())
                || "teacher".equalsIgnoreCase(principal.role())
                || principal.uid().equals(poll.getCreatedByUid());
        if (!allowed) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only staff or the poll creator can manage this poll.");
        }
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    private static String rawStr(Object o) {
        return o == null ? "" : String.valueOf(o);
    }

    private static String nonEmpty(Object o, String fallback) {
        String s = str(o);
        return s.isEmpty() ? fallback : s;
    }

    private static String nullable(Object o) {
        String s = str(o);
        return s.isEmpty() ? null : s;
    }
}
